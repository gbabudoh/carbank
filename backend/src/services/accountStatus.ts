import { prisma } from '../config/db';

/**
 * Whether an account may still use the app. Asked on every request, so the
 * answer is remembered briefly; suspending someone clears it at once.
 */
const REMEMBER_MS = 30_000;
const known = new Map<string, { open: boolean; until: number }>();

export async function isAccountOpen(userId: string): Promise<boolean> {
  const now = Date.now();
  const hit = known.get(userId);
  if (hit && hit.until > now) return hit.open;

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { suspendedAt: true } });
  const open = user !== null && user.suspendedAt === null;
  if (known.size > 10_000) known.clear();
  known.set(userId, { open, until: now + REMEMBER_MS });
  return open;
}

export const forgetAccount = (userId: string) => { known.delete(userId); };
