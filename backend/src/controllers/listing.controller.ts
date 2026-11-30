import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { validateVin, hashVin, decodeVin } from '../services/vinDecoder';
import { calculateListingScore, CarListingMetrics } from '../services/rankingAlgorithm';
import { generateUploadKey, getPublicUrl, getPresignedUploadUrl } from '../services/mediaProcessor';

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
        seller: { select: { id: true, fullName: true, tier: true, responseRate: true, state: true } },
        _count: { select: { messages: true, calls: true } },
      },
      take: 100,
    });

    const scored = listings.map((l) => {
      const metrics: CarListingMetrics = {
        id: l.id,
        sellerTier: l.seller.tier as 'BASIC' | 'PRO',
        createdAt: l.createdAt,
        isVinVerified: true,
        hasClearAudioInVideos: true,
        sellerResponseRate: l.seller.responseRate,
        videoCallCompletionCount: l._count.calls,
        messageDropCount: l._count.messages,
        state: l.state,
        lga: l.lga,
      };
      return { ...l, score: calculateListingScore(metrics, buyer), priceNaira: l.priceNaira.toString() };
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
    if (make) where.make = { contains: make as string, mode: 'insensitive' };
    if (condition) where.condition = condition as string;
    if (minPrice || maxPrice) {
      where.priceNaira = {};
      if (minPrice) where.priceNaira.gte = BigInt(minPrice as string);
      if (maxPrice) where.priceNaira.lte = BigInt(maxPrice as string);
    }

    const listings = await prisma.carListing.findMany({
      where,
      include: {
        seller: { select: { id: true, fullName: true, tier: true, state: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    res.json({
      listings: listings.map((l) => ({ ...l, priceNaira: l.priceNaira.toString() })),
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

// --- Create listing ---

router.post('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const body = createListingSchema.parse(req.body);

    if (!validateVin(body.vin)) {
      res.status(400).json({ error: 'Invalid VIN format' });
      return;
    }

    const vinH = hashVin(body.vin);
    const existing = await prisma.carListing.findUnique({ where: { vinHash: vinH } });
    if (existing) {
      res.status(409).json({ error: 'A listing with this VIN already exists' });
      return;
    }

    const decoded = decodeVin(body.vin);

    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    const daysActive = user?.tier === 'PRO' ? 30 : 14;

    const listing = await prisma.carListing.create({
      data: {
        sellerId: req.userId!,
        vinHash: vinH,
        vinRaw: body.vin.toUpperCase(),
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
        isActive: false,
        expiresAt: new Date(Date.now() + daysActive * 24 * 60 * 60 * 1000),
      },
    });

    res.status(201).json({
      listing: { ...listing, priceNaira: listing.priceNaira.toString() },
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
        seller: { select: { id: true, fullName: true, tier: true, responseRate: true, state: true, phone: true } },
      },
    });
    if (!listing) {
      res.status(404).json({ error: 'Listing not found' });
      return;
    }
    res.json({ listing: { ...listing, priceNaira: listing.priceNaira.toString() } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
