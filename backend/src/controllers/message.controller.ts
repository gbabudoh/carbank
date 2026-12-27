import { Router, Response } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { ownStatus } from '../services/listingStatus';

const router = Router();

const PAGE = 50;
/** Conversations shown in the inbox, newest first */
const INBOX_SIZE = 100;

const sendMessageSchema = z.object({
  listingId: z.string().uuid(),
  receiverId: z.string().uuid(),
  content: z.string().trim().min(1).max(500),
});

const conversationSchema = z.object({
  listingId: z.string().uuid(),
  userId: z.string().uuid(),
  /** Oldest message already on screen, to load the ones before it */
  before: z.string().uuid().optional(),
});

const carSelect = {
  id: true, sellerId: true, make: true, model: true, year: true, priceNaira: true,
  exteriorVideoUrl: true, isActive: true, expiresAt: true, removedAt: true,
} satisfies Prisma.CarListingSelect;

type Car = Prisma.CarListingGetPayload<{ select: typeof carSelect }>;

/** What the other person may know about the car: not why it is off sale. */
function carCard(car: Car) {
  const { priceNaira, isActive, expiresAt, removedAt, ...rest } = car;
  const own = ownStatus({ isActive, expiresAt, removedAt });
  return {
    ...rest,
    priceNaira: priceNaira.toString(),
    status: own === 'live' || own === 'sold' ? own : 'unavailable',
    canOpen: !removedAt,
  };
}

const between = (listingId: string, a: string, b: string): Prisma.MessageDropWhereInput => ({
  listingId,
  OR: [{ senderId: a, receiverId: b }, { senderId: b, receiverId: a }],
});

/**
 * Why `me` may not write to `other` about this car, or null if they may. Buyers
 * write to the seller; the seller only answers buyers who wrote first.
 */
async function writingProblem(
  car: Pick<Car, 'id' | 'sellerId'>,
  me: string,
  other: { id: string; suspendedAt: Date | null } | null,
): Promise<string | null> {
  if (other?.id === me) return 'This is your own car, so there is nobody to reply to.';
  if (!other || other.suspendedAt) return 'This person is no longer on CarBank.';
  if (other.id === car.sellerId) return null;
  if (me === car.sellerId) {
    const wrote = await prisma.messageDrop.findFirst({
      where: { listingId: car.id, senderId: other.id, receiverId: me },
      select: { id: true },
    });
    if (wrote) return null;
  }
  return 'You can only message the seller of this car.';
}

router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  const body = sendMessageSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: 'Please write a message of up to 500 characters.' });
    return;
  }
  const { listingId, receiverId, content } = body.data;

  try {
    const [car, receiver] = await Promise.all([
      prisma.carListing.findUnique({ where: { id: listingId }, select: { id: true, sellerId: true } }),
      prisma.user.findUnique({ where: { id: receiverId }, select: { id: true, suspendedAt: true } }),
    ]);
    if (!car) {
      res.status(404).json({ error: 'This car is no longer on CarBank.' });
      return;
    }
    const problem = await writingProblem(car, req.userId!, receiver);
    if (problem) {
      res.status(403).json({ error: problem });
      return;
    }

    const message = await prisma.messageDrop.create({
      data: { listingId, senderId: req.userId!, receiverId, content },
      select: { id: true, senderId: true, content: true, createdAt: true },
    });
    res.status(201).json({ message });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

/** One row for each car and person, with the latest message between them. */
router.get('/conversations', authenticate, async (req: AuthRequest, res: Response) => {
  const me = req.userId!;
  try {
    const latest = await prisma.$queryRaw<
      { listingId: string; other: string; content: string; senderId: string; createdAt: Date; unread: number }[]
    >`
      WITH mine AS (
        SELECT *, CASE WHEN "senderId" = ${me} THEN "receiverId" ELSE "senderId" END AS other
        FROM "MessageDrop"
        WHERE "senderId" = ${me} OR "receiverId" = ${me}
      )
      SELECT * FROM (
        SELECT DISTINCT ON ("listingId", other)
          "listingId", other, content, "senderId", "createdAt",
          (COUNT(*) FILTER (WHERE "receiverId" = ${me} AND NOT "isRead")
            OVER (PARTITION BY "listingId", other))::int AS unread
        FROM mine
        ORDER BY "listingId", other, "createdAt" DESC, id DESC
      ) AS newest
      ORDER BY "createdAt" DESC
      LIMIT ${INBOX_SIZE}`;

    const [cars, people] = await Promise.all([
      prisma.carListing.findMany({
        where: { id: { in: [...new Set(latest.map((c) => c.listingId))] } },
        select: carSelect,
      }),
      prisma.user.findMany({
        where: { id: { in: [...new Set(latest.map((c) => c.other))] } },
        select: { id: true, fullName: true, avatarUrl: true },
      }),
    ]);
    const carById = new Map(cars.map((c) => [c.id, carCard(c)]));
    const personById = new Map(people.map((p) => [p.id, p]));

    res.json({
      conversations: latest.map((c) => ({
        car: carById.get(c.listingId),
        person: personById.get(c.other),
        lastMessage: { content: c.content, senderId: c.senderId, createdAt: c.createdAt },
        unread: c.unread,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

/** How many conversations have something new, for the number on the Inbox tab. */
router.get('/unread', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const waiting = await prisma.messageDrop.groupBy({
      by: ['listingId', 'senderId'],
      where: { receiverId: req.userId!, isRead: false },
    });
    res.json({ conversations: waiting.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

/** The messages with one person about one car, oldest first. Marks them read. */
router.get('/conversations/:listingId/:userId', authenticate, async (req: AuthRequest, res: Response) => {
  const asked = conversationSchema.safeParse({ ...req.params, before: req.query.before });
  if (!asked.success) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const { listingId, userId, before } = asked.data;
  const me = req.userId!;

  try {
    const where = between(listingId, me, userId);
    // Only a message from this same conversation can say where to continue
    const from = before && (await prisma.messageDrop.findFirst({ where: { ...where, id: before }, select: { id: true } }));
    const [found, car, person] = await Promise.all([
      prisma.messageDrop.findMany({
        where,
        select: { id: true, senderId: true, content: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: PAGE + 1,
        ...(from && { cursor: { id: from.id }, skip: 1 }),
      }),
      prisma.carListing.findUnique({ where: { id: listingId }, select: carSelect }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, fullName: true, avatarUrl: true, suspendedAt: true },
      }),
    ]);
    if (!car || !person || (found.length === 0 && !from)) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    if (!from) {
      await prisma.messageDrop.updateMany({
        where: { listingId, senderId: userId, receiverId: me, isRead: false },
        data: { isRead: true },
      });
    }

    const { suspendedAt, ...shown } = person;
    res.json({
      car: carCard(car),
      person: shown,
      messages: found.slice(0, PAGE).reverse(),
      hasMore: found.length > PAGE,
      cannotReply: await writingProblem(car, me, { id: person.id, suspendedAt }),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
