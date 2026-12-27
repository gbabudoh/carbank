import { Router, Response } from 'express';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { validateVin, hashVin, decodeVin } from '../services/vinDecoder';
import { calculateListingScore, CarListingMetrics } from '../services/rankingAlgorithm';
import { generateUploadKey, getPublicUrl, getPresignedUploadUrl, uploadedVideoProblem } from '../services/mediaProcessor';
import { effectiveTier, limitsFor, atListingLimit } from '../config/tiers';
import { SOLD, onSale } from '../services/listingStatus';

const router = Router();

const PAGE_SIZE = 20;

const createListingSchema = z.object({
  vin: z.string().length(17),
  make: z.string().min(1),
  model: z.string().min(1),
  year: z.number().int().min(1990).max(2027),
  mileageKm: z.number().int().min(0),
  previousOwners: z.number().int().min(0),
  condition: z.enum(['FOREIGN_USED', 'NIGERIAN_USED', 'BRAND_NEW']),
  priceNaira: z.number().int().min(100000),
  state: z.string().min(2),
  lga: z.string().min(2),
  area: z.string().max(80).optional(),
  customDutyPaid: z.boolean(),
  exteriorVideoUrl: z.string().url(),
  interiorVideoUrl: z.string().url(),
});

/**
 * Sellers are labelled dealer or individual from their tier, so a lapsed
 * plan must read as BASIC here just as it does in the feed.
 */
function publicSeller<T extends { tier: string; proExpiresAt: Date | null }>(seller: T) {
  const { proExpiresAt, ...rest } = seller;
  return { ...rest, tier: effectiveTier(seller) };
}

/**
 * Every car leaves the server through here. The VIN stays behind: copied
 * chassis numbers are used to clone cars and forge papers. So do staff notes.
 */
function publicListing<T extends {
  vinRaw: string; vinHash: string; priceNaira: bigint;
  removedAt: Date | null; removedReason: string | null; reviewedAt: Date | null;
}>(listing: T) {
  const { vinRaw, vinHash, priceNaira, removedAt, removedReason, reviewedAt, ...rest } = listing;
  return { ...rest, priceNaira: priceNaira.toString() };
}

// --- Static routes BEFORE /:id wildcard ---

router.get('/feed', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const viewer = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { state: true, lga: true },
    });

    // Explicit query params win, so the buyer can browse another area.
    const buyer = {
      state: (req.query.state as string) || viewer?.state || 'Lagos',
      lga: (req.query.lga as string) || viewer?.lga || null,
    };
    const page = parseInt(req.query.page as string) || 1;
    const limit = 20;

    const listings = await prisma.carListing.findMany({
      where: onSale(),
      include: {
        seller: {
          select: {
            id: true, fullName: true, tier: true, proExpiresAt: true,
            responseRate: true, state: true,
          },
        },
        _count: { select: { messages: true, calls: true } },
      },
      take: 100,
    });

    const scored = listings.map((l) => {
      // Resolved per-request rather than trusting the stored enum, so a
      // lapsed subscription stops earning the ranking boost immediately.
      const sellerTier = effectiveTier(l.seller);
      const metrics: CarListingMetrics = {
        id: l.id,
        sellerTier,
        createdAt: l.createdAt,
        isVinVerified: true,
        hasClearAudioInVideos: true,
        sellerResponseRate: l.seller.responseRate,
        videoCallCompletionCount: l._count.calls,
        messageDropCount: l._count.messages,
        state: l.state,
        lga: l.lga,
      };
      return {
        ...publicListing(l),
        seller: publicSeller(l.seller),
        score: calculateListingScore(metrics, buyer),
      };
    });

    scored.sort((a, b) => b.score - a.score);
    const paginated = scored.slice((page - 1) * limit, page * limit);

    res.json({ listings: paginated, page, total: scored.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

const SEARCH_ORDER = {
  newest: { createdAt: 'desc' },
  cheapest: { priceNaira: 'asc' },
  dearest: { priceNaira: 'desc' },
  mileage: { mileageKm: 'asc' },
} as const;

const wholeNumber = z.string().regex(/^\d{1,15}$/).transform(Number).optional();
const searchSchema = z.object({
  q: z.string().max(80).optional(),
  state: z.string().max(80).optional(),
  lga: z.string().max(80).optional(),
  condition: createListingSchema.shape.condition.optional(),
  minPrice: wholeNumber,
  maxPrice: wholeNumber,
  minYear: z.string().regex(/^\d{4}$/).transform(Number).optional(),
  dutyPaid: z.literal('true').optional(),
  sort: z.enum(['newest', 'cheapest', 'dearest', 'mileage']).default('newest'),
  page: z.string().regex(/^[1-9]\d{0,5}$/).transform(Number).default(1),
});

/** One typed word may be part of a make, model or place, or a whole year. */
function matchesWord(word: string): Prisma.CarListingWhereInput {
  const has = { contains: word, mode: 'insensitive' as const };
  return {
    OR: [
      { make: has }, { model: has }, { state: has }, { lga: has }, { area: has },
      ...(/^\d{4}$/.test(word) ? [{ year: Number(word) }] : []),
    ],
  };
}

router.get('/search', authenticate, async (req: AuthRequest, res: Response) => {
  const asked = searchSchema.safeParse(req.query);
  if (!asked.success) {
    res.status(400).json({ error: 'Please check your search and try again.' });
    return;
  }
  const { q, state, lga, condition, minPrice, maxPrice, minYear, dutyPaid, sort, page } = asked.data;

  try {
    const where: Prisma.CarListingWhereInput = {
      ...onSale(),
      state,
      lga,
      condition,
      priceNaira: { gte: minPrice, lte: maxPrice },
      year: { gte: minYear },
      customDutyPaid: dutyPaid && true,
      AND: (q ?? '').split(/[\s,]+/).filter(Boolean).map(matchesWord),
    };

    const [listings, total] = await Promise.all([
      prisma.carListing.findMany({
        where,
        include: {
          seller: { select: { id: true, fullName: true, tier: true, proExpiresAt: true, state: true } },
        },
        // The id settles ties, so no car is repeated or missed between pages
        orderBy: [SEARCH_ORDER[sort], { id: 'asc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.carListing.count({ where }),
    ]);

    res.json({
      listings: listings.map((l) => ({
        ...publicListing(l),
        seller: publicSeller(l.seller),
      })),
      total,
      hasMore: page * PAGE_SIZE < total,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/upload-url/:type', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const type = req.params.type as 'exterior' | 'interior';
    if (type !== 'exterior' && type !== 'interior') {
      res.status(400).json({ error: 'Type must be exterior or interior' });
      return;
    }
    const key = generateUploadKey(req.userId!, type);
    const uploadUrl = await getPresignedUploadUrl(key);
    const publicUrl = getPublicUrl(key);
    res.json({ uploadUrl, publicUrl, key });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate upload URL' });
  }
});

// --- A seller's own cars, and dealer catalogues ---

function ownStatus(l: { isActive: boolean; expiresAt: Date; removedAt: Date | null }) {
  if (l.removedAt) return 'removed';
  if (!l.isActive) return l.expiresAt.getTime() === SOLD.getTime() ? 'sold' : 'unpaid';
  return l.expiresAt > new Date() ? 'live' : 'expired';
}

const pageOf = (req: AuthRequest) => Math.max(1, parseInt(req.query.page as string) || 1);

router.get('/mine', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const page = pageOf(req);
    const where = { sellerId: req.userId! };
    const [rows, total] = await Promise.all([
      prisma.carListing.findMany({
        where,
        include: { _count: { select: { messages: true, calls: true } } },
        // Live, expired, unpaid, sold, then those removed by staff
        orderBy: [
          { removedAt: { sort: 'asc', nulls: 'first' } },
          { isActive: 'desc' }, { expiresAt: 'desc' }, { id: 'asc' },
        ],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.carListing.count({ where }),
    ]);
    res.json({
      listings: rows.map(({ _count, ...l }) => ({
        ...publicListing(l),
        interest: _count,
        status: ownStatus(l),
        removedReason: l.removedReason,
      })),
      total,
      hasMore: page * PAGE_SIZE < total,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/:id/sold', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { count } = await prisma.carListing.updateMany({
      where: { id: String(req.params.id), sellerId: req.userId!, isActive: true },
      data: { isActive: false, expiresAt: SOLD },
    });
    if (count === 0) {
      res.status(404).json({ error: 'Car not found, or already marked as sold.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Puts an expired or unpaid car back up as it was. Dealers at once, others once they have paid. */
router.post('/:id/relist', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.id);
    const listing = await prisma.carListing.findUnique({ where: { id }, include: { seller: true } });
    if (!listing || listing.sellerId !== req.userId) {
      res.status(404).json({ error: 'Car not found.' });
      return;
    }
    const status = ownStatus(listing);
    if (status !== 'expired' && status !== 'unpaid') {
      res.status(409).json({ error: 'This car cannot be put live again. Please refresh the page.' });
      return;
    }

    const tier = effectiveTier(listing.seller);
    const limits = limitsFor(tier);
    const live = await prisma.carListing.count({
      where: { sellerId: listing.sellerId, isActive: true, expiresAt: { gt: new Date() } },
    });
    if (atListingLimit(tier, live)) {
      res.status(403).json({
        error: `You already have ${live} cars live, which is your limit. Mark one as sold or choose a bigger plan.`,
      });
      return;
    }

    const requiresPayment = limits.billing === 'per_listing';
    if (!requiresPayment) {
      await prisma.carListing.update({
        where: { id },
        data: { isActive: true, expiresAt: new Date(Date.now() + limits.listingDays * 24 * 60 * 60 * 1000) },
      });
    }
    res.json({ requiresPayment });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/dealer/:sellerId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const dealer = await prisma.user.findUnique({
      where: { id: String(req.params.sellerId) },
      select: {
        id: true, fullName: true, avatarUrl: true, tier: true, proExpiresAt: true,
        responseRate: true, state: true, lga: true, suspendedAt: true,
      },
    });
    const tier = dealer ? effectiveTier(dealer) : 'BASIC';
    // A catalogue is part of a monthly plan, so it closes when the plan lapses
    if (!dealer || dealer.suspendedAt || tier === 'BASIC') {
      res.status(404).json({ error: 'This dealer catalogue is not available.' });
      return;
    }

    const page = pageOf(req);
    const where = { ...onSale(), sellerId: dealer.id };
    const live = await prisma.carListing.count({ where });
    // Matters after a downgrade, when more cars can be live than the plan shows
    const total = Math.min(live, limitsFor(tier).maxActiveListings ?? live);
    const skip = (page - 1) * PAGE_SIZE;
    const take = Math.max(0, Math.min(PAGE_SIZE, total - skip));
    const rows = take === 0 ? [] : await prisma.carListing.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip,
      take,
    });

    const { suspendedAt, ...open } = dealer;
    const seller = publicSeller(open);
    res.json({
      dealer: seller,
      listings: rows.map((l) => ({ ...publicListing(l), seller })),
      total,
      hasMore: skip + take < total,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// --- Create listing ---

router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const body = createListingSchema.parse(req.body);

    if (!validateVin(body.vin)) {
      res.status(400).json({ error: 'Invalid VIN format' });
      return;
    }

    const videoProblems = await Promise.all(
      [body.exteriorVideoUrl, body.interiorVideoUrl].map((url) => uploadedVideoProblem(url, req.userId!))
    );
    const videoProblem = videoProblems.find(Boolean);
    if (videoProblem) {
      res.status(400).json({ error: videoProblem });
      return;
    }

    const vinH = hashVin(body.vin);
    const existing = await prisma.carListing.findUnique({ where: { vinHash: vinH } });
    const stillLive = existing?.isActive && existing.expiresAt > new Date();
    if (existing && (stillLive || existing.sellerId !== req.userId)) {
      res.status(409).json({ error: 'A listing with this VIN already exists' });
      return;
    }

    // Listing it again must not undo a decision made by staff
    if (existing?.removedAt) {
      res.status(403).json({
        error: 'CarBank removed this car, so it cannot be listed again. Please contact support.',
      });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const tier = effectiveTier(user);
    const limits = limitsFor(tier);

    // Count only live listings — expired ones free up a slot, so the cap
    // limits feed presence rather than lifetime postings.
    const activeCount = await prisma.carListing.count({
      where: { sellerId: user.id, isActive: true, expiresAt: { gt: new Date() } },
    });

    if (atListingLimit(tier, activeCount)) {
      res.status(403).json({
        error:
          tier === 'SHOWROOM'
            ? 'You have reached your active listing limit.'
            : `Your ${limits.label} plan allows ${limits.maxActiveListings} active listings. Upgrade to list more.`,
        code: 'LISTING_LIMIT_REACHED',
        tier,
        activeCount,
        maxActiveListings: limits.maxActiveListings,
      });
      return;
    }

    // Monthly plans already cover listings, so those go live at once.
    // Pay-per-listing cars wait for their payment.
    const requiresPayment = limits.billing === 'per_listing';
    const decoded = decodeVin(body.vin);
    const data = {
      make: decoded.make || body.make,
      model: body.model,
      year: decoded.year || body.year,
      mileageKm: body.mileageKm,
      previousOwners: body.previousOwners,
      condition: body.condition,
      priceNaira: BigInt(body.priceNaira),
      state: body.state,
      lga: body.lga,
      area: body.area,
      customDutyPaid: body.customDutyPaid,
      exteriorVideoUrl: body.exteriorVideoUrl,
      interiorVideoUrl: body.interiorVideoUrl,
      isActive: !requiresPayment,
      expiresAt: new Date(Date.now() + limits.listingDays * 24 * 60 * 60 * 1000),
    };

    // The same seller listing a car again (unpaid, sold or expired) reuses its record
    const listing = existing
      ? await prisma.carListing.update({ where: { id: existing.id }, data: { ...data, reviewedAt: null } })
      : await prisma.carListing.create({
          data: { ...data, sellerId: user.id, vinHash: vinH, vinRaw: body.vin.toUpperCase() },
        });

    res.status(existing ? 200 : 201).json({
      listing: publicListing(listing),
      requiresPayment,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// --- Single listing (wildcard LAST) ---

router.get('/:id', async (req, res) => {
  try {
    const listing = await prisma.carListing.findUnique({
      where: { id: req.params.id, removedAt: null, seller: { suspendedAt: null } },
      include: {
        seller: { select: { id: true, fullName: true, avatarUrl: true, tier: true, proExpiresAt: true, responseRate: true, state: true } },
      },
    });
    if (!listing) {
      res.status(404).json({ error: 'Listing not found' });
      return;
    }
    res.json({
      listing: {
        ...publicListing(listing),
        seller: publicSeller(listing.seller),
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
