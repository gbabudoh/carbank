import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import type { User } from '@prisma/client';
import { prisma } from '../config/db';
import { effectiveTier, limitsFor } from '../config/tiers';
import { appleSignIn } from '../services/appleAccount';
import { googleSignIn, type SocialSignIn } from '../services/googleAccount';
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

const socialSchema = z.object({
  credential: z.string().max(5000),
  /** Proves an existing account is theirs, the first time they use Google or Apple with it. */
  password: z.string().max(200).optional(),
  details: registerSchema.pick({ fullName: true, phone: true, state: true, lga: true }).optional(),
});

const SUSPENDED = {
  error: 'Your account has been suspended. Please contact CarBank support.',
  code: 'SUSPENDED',
};

function session(user: User) {
  const { id, fullName, email, state, lga, tier } = user;
  return {
    token: jwt.sign({ userId: id }, process.env.JWT_SECRET!, { expiresIn: '30d' }),
    user: { id, fullName, email, state, lga, tier },
  };
}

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

    res.status(201).json(session(user));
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
      res.status(403).json(SUSPENDED);
      return;
    }

    res.json(session(user));
  } catch (err) {
    if (err instanceof z.ZodError) {
      res.status(400).json({ error: err.issues });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

/**
 * Signs in with Google or Apple. Answers with a session, or with the step still
 * needed: `details` for a new user, `password` for an account that already has
 * this email.
 */
const socialRoute = ({ name, idField, isOn, read }: SocialSignIn) => async (req: Request, res: Response) => {
  if (!isOn()) {
    res.status(503).json({ error: `${name} sign-in is not available yet.` });
    return;
  }
  const asked = socialSchema.safeParse(req.body);
  if (!asked.success) {
    res.status(400).json({ error: 'Please check your details and try again.' });
    return;
  }
  const { credential, password, details } = asked.data;

  try {
    const account = await read(credential);
    if (!account) {
      res.status(401).json({ error: `${name} sign-in did not work. Please try again.` });
      return;
    }

    let user = await prisma.user.findFirst({ where: { [idField]: account.id } });

    if (!user) {
      const { email } = account;
      if (!email) {
        res.status(400).json({ error: `${name} did not share an email address. Please register with your email instead.` });
        return;
      }
      const sameEmail = await prisma.user.findFirst({
        where: { email: { equals: email.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' } },
      });
      if (sameEmail?.[idField]) {
        res.status(409).json({ error: `This email is already linked to another ${name} account.` });
        return;
      }
      if (sameEmail) {
        // Emails are not checked when registering, so someone else may have
        // opened this account. The password shows it really is theirs, unless
        // Google or Apple has already vouched for this email.
        const proven = !!(sameEmail.googleId || sameEmail.appleId);
        if (!proven && password === undefined) {
          res.json({ step: 'password', email: sameEmail.email });
          return;
        }
        if (!proven && !(await bcrypt.compare(password!, sameEmail.passwordHash))) {
          res.status(401).json({ error: 'That password is not right.' });
          return;
        }
        user = await prisma.user.update({ where: { id: sameEmail.id }, data: { [idField]: account.id } });
      } else {
        if (!details) {
          res.json({ step: 'details', name: account.name, email });
          return;
        }
        user = await prisma.user.create({
          data: {
            ...details,
            email,
            [idField]: account.id,
            // Nobody knows this one, so only Google or Apple can open the account
            passwordHash: await bcrypt.hash(crypto.randomBytes(32).toString('base64'), 12),
          },
        });
      }
    }

    if (user.suspendedAt) {
      res.status(403).json(SUSPENDED);
      return;
    }
    res.json(session(user));
  } catch (err) {
    if ((err as { code?: string }).code === 'P2002') {
      res.status(409).json({ error: 'That phone number is already registered.' });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
};

router.post('/google', socialRoute(googleSignIn));
router.post('/apple', socialRoute(appleSignIn));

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
