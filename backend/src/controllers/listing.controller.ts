import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { validateVin, hashVin, decodeVin } from '../services/vinDecoder';
import { calculateListingScore, CarListingMetrics } from '../services/rankingAlgorithm';
import { generateUploadKey, getPublicUrl, getPresignedUploadUrl, uploadedVideoProblem } from '../services/mediaProcessor';
import { effectiveTier, limitsFor, atListingLimit } from '../config/tiers';

const router = Router();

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
 * chassis numbers are used to clone cars and forge papers.
 */
function publicListing<T extends { vinRaw: string; vinHash: string; priceNaira: bigint }>(listing: T) {
  const { vinRaw, vinHash, priceNaira, ...rest } = listing;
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
      where: { isActive: true, expiresAt: { gt: new Date() } },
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

router.get('/search', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { state, lga, area, make, condition, minPrice, maxPrice } = req.query;
    const where: any = { isActive: true, expiresAt: { gt: new Date() } };

    if (state) where.state = state as string;
    if (lga) where.lga = lga as string;
    if (area) where.area = { contains: area as string, mode: 'insensitive' };
    if (make) {
      const q = (make as string).trim();
      where.OR = [
        { make: { contains: q, mode: 'insensitive' } },
        { model: { contains: q, mode: 'insensitive' } },
      ];
    }
    if (condition) where.condition = condition as string;
    if (minPrice || maxPrice) {
      where.priceNaira = {};
      if (minPrice) where.priceNaira.gte = BigInt(minPrice as string);
      if (maxPrice) where.priceNaira.lte = BigInt(maxPrice as string);
    }

    const listings = await prisma.carListing.findMany({
      where,
      include: {
        seller: { select: { id: true, fullName: true, tier: true, proExpiresAt: true, state: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json({
      listings: listings.map((l) => ({
        ...publicListing(l),
        seller: publicSeller(l.seller),
      })),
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

const PAGE_SIZE = 20;

/**
 * There is no "sold" column, so a sold car is stored as inactive with this
 * expiry. Unpaid cars are inactive too, but always carry a real date.
 */
const SOLD = new Date(0);

function ownStatus(l: { isActive: boolean; expiresAt: Date }) {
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
        // Live cars first, newest at the top
        orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.carListing.count({ where }),
    ]);
    res.json({
      listings: rows.map((l) => ({
        ...publicListing(l),
        status: ownStatus(l),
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

router.get('/dealer/:sellerId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const dealer = await prisma.user.findUnique({
      where: { id: String(req.params.sellerId) },
      select: {
        id: true, fullName: true, tier: true, proExpiresAt: true,
        responseRate: true, state: true, lga: true,
      },
    });
    const tier = dealer ? effectiveTier(dealer) : 'BASIC';
    // A catalogue is part of a monthly plan, so it closes when the plan lapses
    if (!dealer || tier === 'BASIC') {
      res.status(404).json({ error: 'This dealer catalogue is not available.' });
      return;
    }

    const page = pageOf(req);
    const where = { sellerId: dealer.id, isActive: true, expiresAt: { gt: new Date() } };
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

    const seller = publicSeller(dealer);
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
      ? await prisma.carListing.update({ where: { id: existing.id }, data })
      : await prisma.carListing.create({
          data: { ...data, sellerId: user.id, vinHash: vinH, vinRaw: body.vin.toUpperCase() },
        });

    res.status(existing ? 200 : 201).json({
      listing: publicListing(listing),
      requiresPayment,
    });
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.errors });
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
      where: { id: req.params.id },
      include: {
        seller: { select: { id: true, fullName: true, tier: true, proExpiresAt: true, responseRate: true, state: true } },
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
