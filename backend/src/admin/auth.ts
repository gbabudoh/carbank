import crypto from 'crypto';
import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { Staff } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/db';
import { AdminError, AdminRequest, PERMISSIONS, handle, writeLog } from './http';
import { derivedKey, hashPassword, seal, sha256, unseal } from './secrets';
import { base32, matchTotp, newTotpSecret } from './totp';

const COOKIE = 'carbank_admin';
const MINUTE = 60_000;
const SESSION_MS = 12 * 60 * MINUTE;
const IDLE_MS = 60 * MINUTE;
const LOCK_MS = 15 * MINUTE;
const MAX_CODE_TRIES = 5;
const MAX_LOGINS_PER_IP = 20;

const router = Router();

const cookieOptions = (req: Request) => ({
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: req.secure,
  path: '/api/admin',
});

function sessionToken(req: Request): string | undefined {
  const pair = req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`));
  return pair?.slice(COOKIE.length + 1);
}

/** Password guesses per address. Kept in memory: a restart only forgives a few tries. */
const attempts = new Map<string, { count: number; resetAt: number }>();
function countAttempt(ip: string) {
  const now = Date.now();
  if (attempts.size > 5000) attempts.clear();
  let entry = attempts.get(ip);
  if (!entry || entry.resetAt < now) attempts.set(ip, (entry = { count: 0, resetAt: now + LOCK_MS }));
  if (++entry.count > MAX_LOGINS_PER_IP) {
    throw new AdminError(429, 'Too many tries. Please wait 15 minutes.');
  }
}

export const passwordRule = z.string()
  .min(12, 'Use at least 12 characters for the password.')
  .refine((p) => Buffer.byteLength(p) <= 72, 'That password is too long.');

export const publicStaff = (s: Staff) => ({
  id: s.id,
  fullName: s.fullName,
  email: s.email,
  role: s.role,
  permissions: PERMISSIONS[s.role],
});

// Compared against when the email is unknown, so both cases take equally long
const DUMMY_HASH = bcrypt.hashSync('no such staff member', 12);

/** Step 1: password. Gives a short-lived ticket, never access. */
router.post('/login', handle(async (req) => {
  countAttempt(req.ip ?? '');
  const { email, password } = z.object({
    email: z.string().trim().toLowerCase(),
    password: z.string().max(200),
  }).parse(req.body);

  const staff = await prisma.staff.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, staff?.passwordHash ?? DUMMY_HASH);
  if (!staff || !ok || staff.disabledAt) throw new AdminError(401, 'Wrong email or password.');

  let setup: { secret: string; url: string } | undefined;
  if (!staff.totpConfirmedAt) {
    // New every time, so one seen earlier with the temporary password is useless
    const secret = newTotpSecret();
    await prisma.staff.update({ where: { id: staff.id }, data: { totpSecret: seal(secret) } });
    const text = base32(secret);
    setup = {
      secret: text,
      url: `otpauth://totp/${encodeURIComponent(`CarBank Admin:${staff.email}`)}?secret=${text}&issuer=CarBank%20Admin`,
    };
  }
  const ticket = jwt.sign({ staffId: staff.id }, derivedKey('ticket'), { expiresIn: '10m' });
  return { ticket, setup, mustChangePassword: staff.mustChangePassword };
}));

/** Step 2: the authenticator code, plus a new password on first sign-in. */
router.post('/verify', handle(async (req, res) => {
  const body = z.object({
    ticket: z.string(),
    code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
    newPassword: z.string().optional(),
  }).parse(req.body);

  let staffId: string;
  try {
    staffId = (jwt.verify(body.ticket, derivedKey('ticket')) as { staffId: string }).staffId;
  } catch {
    throw new AdminError(401, 'That took too long. Please sign in again.');
  }

  const staff = await prisma.staff.findUnique({ where: { id: staffId } });
  if (!staff || staff.disabledAt || !staff.totpSecret) throw new AdminError(401, 'Please sign in again.');
  if (staff.lockedUntil && staff.lockedUntil > new Date()) {
    throw new AdminError(429, 'Too many wrong codes. Please wait 15 minutes.');
  }

  let passwordHash: string | undefined;
  if (staff.mustChangePassword) {
    const password = passwordRule.parse(body.newPassword ?? '');
    if (await bcrypt.compare(password, staff.passwordHash)) {
      throw new AdminError(400, 'Choose a password different from the temporary one.');
    }
    passwordHash = await hashPassword(password);
  }

  const step = matchTotp(unseal(staff.totpSecret), body.code);
  // Conditional, so the same code cannot be used twice, even at the same moment
  const { count } = step === null ? { count: 0 } : await prisma.staff.updateMany({
    where: {
      id: staff.id,
      totpSecret: staff.totpSecret,
      OR: [{ lastTotpStep: null }, { lastTotpStep: { lt: step } }],
    },
    data: {
      lastTotpStep: step,
      failedCodes: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
      totpConfirmedAt: staff.totpConfirmedAt ?? new Date(),
      ...(passwordHash && { passwordHash, mustChangePassword: false }),
    },
  });
  if (count === 0) {
    const { failedCodes } = await prisma.staff.update({
      where: { id: staff.id },
      data: { failedCodes: { increment: 1 } },
    });
    if (failedCodes >= MAX_CODE_TRIES) {
      await prisma.staff.update({
        where: { id: staff.id },
        data: { failedCodes: 0, lockedUntil: new Date(Date.now() + LOCK_MS) },
      });
      await writeLog(prisma, req, staff, 'Locked for 15 minutes after wrong codes');
    }
    throw new AdminError(401, 'That code did not work. Wait for the next one and try again.');
  }

  const token = crypto.randomBytes(32).toString('base64url');
  await prisma.$transaction([
    prisma.staffSession.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    prisma.staffSession.create({
      data: { id: sha256(token), staffId: staff.id, expiresAt: new Date(Date.now() + SESSION_MS) },
    }),
    writeLog(prisma, req, staff, 'Signed in'),
  ]);
  res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: SESSION_MS });
  return { staff: publicStaff(staff) };
}));

/** Everything past sign-in goes through here. */
export async function requireStaff(req: Request, res: Response, next: NextFunction) {
  try {
    const token = sessionToken(req);
    const now = Date.now();
    const session = token && await prisma.staffSession.findUnique({
      where: { id: sha256(token) },
      include: { staff: true },
    });
    if (
      !session || session.staff.disabledAt ||
      session.expiresAt.getTime() < now || session.lastSeenAt.getTime() < now - IDLE_MS
    ) {
      res.status(401).json({ error: 'Please sign in.' });
      return;
    }
    if (session.lastSeenAt.getTime() < now - MINUTE) {
      await prisma.staffSession.updateMany({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
    }
    (req as AdminRequest).staff = session.staff;
    (req as AdminRequest).sessionId = session.id;
    next();
  } catch (err) {
    console.error('Admin session check failed:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
}

router.post('/logout', requireStaff, handle(async (req, res) => {
  await prisma.staffSession.deleteMany({ where: { id: req.sessionId } });
  res.clearCookie(COOKIE, cookieOptions(req));
}));

export default router;
