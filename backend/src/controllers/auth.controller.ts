import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/db';
import { effectiveTier, limitsFor } from '../config/tiers';
import avatarRoutes from './avatar.controller';

const router = Router();

router.use('/me/avatar', avatarRoutes);

const registerSchema = z.object({
  fullName: z.string().min(2),
  phone: z.string().min(10),
  email: z.string().email(),
  password: z.string().min(6),
  state: z.string().min(2),
  lga: z.string().min(2).optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string(),
});

router.post('/register', async (req: Request, res: Response) => {
  try {
    const body = registerSchema.parse(req.body);
    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: body.email }, { phone: body.phone }] },
    });
    if (existing) {
      res.status(409).json({ error: 'Email or phone already registered' });
      return;
    }

    const passwordHash = await bcrypt.hash(body.password, 12);
    const user = await prisma.user.create({
      data: {
        fullName: body.fullName,
        phone: body.phone,
        email: body.email,
        passwordHash,
        state: body.state,
        lga: body.lga,
      },
    });

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET!, {
      expiresIn: '30d',
    });

    res.status(201).json({
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        state: user.state,
        lga: user.lga,
        tier: user.tier,
      },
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

router.post('/login', async (req: Request, res: Response) => {
  try {
    const body = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    if (user.suspendedAt) {
      res.status(403).json({
        error: 'Your account has been suspended. Please contact CarBank support.',
        code: 'SUSPENDED',
      });
      return;
    }

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET!, {
      expiresIn: '30d',
    });

    res.json({
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        state: user.state,
        lga: user.lga,
        tier: user.tier,
      },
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

router.get('/me', async (req: Request, res: Response) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing token' });
    return;
  }
  try {
    const payload = jwt.verify(header.slice(7), process.env.JWT_SECRET!) as { userId: string };
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, fullName: true, email: true, phone: true, state: true, lga: true, tier: true, proExpiresAt: true, responseRate: true, avatarUrl: true, createdAt: true, suspendedAt: true },
    });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const { suspendedAt, ...account } = user;
    if (suspendedAt) {
      res.status(401).json({ error: 'This account is not active' });
      return;
    }

    const tier = effectiveTier(user);

    // Self-heal: if the subscription has lapsed, write the downgrade
    // once rather than relying on a scheduled job.
    if (user.tier === 'PRO' && tier === 'BASIC') {
      await prisma.user.update({
        where: { id: user.id },
        data: { tier: 'BASIC' },
      });
    }

    const limits = limitsFor(tier);
    const activeListings = await prisma.carListing.count({
      where: { sellerId: user.id, isActive: true, expiresAt: { gt: new Date() } },
    });

    res.json({
      user: {
        ...account,
        tier,
        activeListings,
        maxActiveListings: limits.maxActiveListings,
      },
    });
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
});

export default router;
