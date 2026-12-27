import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

const sendMessageSchema = z.object({
  listingId: z.string().uuid(),
  receiverId: z.string().uuid(),
  content: z.string().min(1).max(500),
});

router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const body = sendMessageSchema.parse(req.body);

    const message = await prisma.messageDrop.create({
      data: {
        listingId: body.listingId,
        senderId: req.userId!,
        receiverId: body.receiverId,
        content: body.content,
      },
    });

    res.status(201).json({ message });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/inbox', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const messages = await prisma.messageDrop.findMany({
      where: { receiverId: req.userId! },
      include: {
        sender: { select: { id: true, fullName: true } },
        listing: { select: { id: true, make: true, model: true, year: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json({ messages });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.patch('/:id/read', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    // Only the person it was sent to can mark a message read
    await prisma.messageDrop.updateMany({
      where: { id: String(req.params.id), receiverId: req.userId! },
      data: { isRead: true },
    });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
