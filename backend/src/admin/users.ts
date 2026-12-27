import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { effectiveTier, limitsFor } from '../config/tiers';
import { forgetAccount } from '../services/accountStatus';
import { finishCall } from '../services/callLifecycle';
import { onSale } from '../services/listingStatus';
import { CAR_ROW, carRow } from './cars';
import { AdminError, AdminRequest, allowed, handle, requires, writeLog } from './http';
import {
  EXPORT_LIMIT, PAGE_SIZE, contains, paging, phoneText, pick, reasonOf, searchText, sendCsv,
} from './lists';
import { paymentRow } from './payments';

const router = Router();

export const planOf = (u: { tier: string; proExpiresAt: Date | null }) => {
  const tier = effectiveTier(u);
  return tier === 'BASIC' ? 'Individual' : limitsFor(tier).label;
};

export const onPaidPlan = () => ({ tier: { not: 'BASIC' as const }, proExpiresAt: { gt: new Date() } });

export const userSearch = (q: string): Prisma.UserWhereInput =>
  q ? { OR: [{ fullName: contains(q) }, { email: contains(q) }, { phone: contains(q) }] } : {};

const userWhere = (req: AdminRequest): Prisma.UserWhereInput => ({
  AND: [
    pick<Prisma.UserWhereInput>({
      dealers: onPaidPlan(),
      // Spelled out: NOT would miss people whose plan end date is empty
      individuals: {
        OR: [{ tier: 'BASIC' }, { proExpiresAt: null }, { proExpiresAt: { lte: new Date() } }],
      },
      suspended: { suspendedAt: { not: null } },
    }, req.query.filter) ?? {},
    userSearch(searchText(req)),
  ],
});

const userSelect = () => ({
  id: true, fullName: true, email: true, phone: true, state: true, tier: true,
  proExpiresAt: true, suspendedAt: true, createdAt: true,
  _count: { select: { listings: { where: onSale() } } },
}) satisfies Prisma.UserSelect;

const NEWEST = [{ createdAt: 'desc' as const }, { id: 'asc' as const }];

router.get('/', requires('users.view'), handle(async (req) => {
  const { page, ...range } = paging(req);
  const where = userWhere(req);
  const [rows, total] = await Promise.all([
    prisma.user.findMany({ where, ...range, select: userSelect(), orderBy: NEWEST }),
    prisma.user.count({ where }),
  ]);
  return {
    rows: rows.map(({ tier, proExpiresAt, suspendedAt, _count, ...u }) => ({
      ...u, plan: planOf({ tier, proExpiresAt }), suspended: suspendedAt !== null, liveCars: _count.listings,
    })),
    total, page, pageSize: PAGE_SIZE,
  };
}));

router.get('/export', requires('users.export'), handle(async (req, res) => {
  const rows = await prisma.user.findMany({
    where: userWhere(req), select: userSelect(), take: EXPORT_LIMIT, orderBy: NEWEST,
  });
  await writeLog(prisma, req, req.staff!, `Downloaded user list (${rows.length} rows)`);
  sendCsv(
    res, 'users',
    ['Name', 'Phone', 'Email', 'State', 'Plan', 'Plan ends', 'Live cars', 'Status', 'Joined'],
    rows.map((u) => {
      const plan = planOf(u);
      return [
        u.fullName, phoneText(u.phone), u.email, u.state, plan, plan === 'Individual' ? null : u.proExpiresAt,
        u._count.listings, u.suspendedAt ? 'suspended' : 'active', u.createdAt,
      ];
    })
  );
}));

router.get('/:id', requires('users.view'), handle(async (req) => {
  const id = String(req.params.id);
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true, fullName: true, email: true, phone: true, state: true, lga: true, tier: true,
      proExpiresAt: true, suspendedAt: true, suspendedReason: true, createdAt: true,
    },
  });
  if (!user) throw new AdminError(404, 'User not found.');
  const [cars, calls, payments] = await Promise.all([
    allowed(req, 'cars.view')
      ? prisma.carListing.findMany({ where: { sellerId: id }, select: CAR_ROW, orderBy: NEWEST, take: 50 })
      : null,
    prisma.videoCall.count({ where: { OR: [{ callerId: id }, { sellerId: id }] } }),
    allowed(req, 'money.view')
      ? prisma.payment.findMany({ where: { userId: id }, orderBy: NEWEST, take: 50 })
      : null,
  ]);
  const { tier, proExpiresAt, ...rest } = user;
  const plan = planOf(user);
  return {
    user: { ...rest, plan, planEndsAt: plan === 'Individual' ? null : proExpiresAt, calls },
    cars: cars?.map(carRow) ?? null,
    payments: payments?.map(paymentRow) ?? null,
  };
}));

async function changeUser(req: AdminRequest, suspend: boolean, reason?: string) {
  const id = String(req.params.id);
  const user = await prisma.user.findUnique({ where: { id }, select: { fullName: true } });
  if (!user) throw new AdminError(404, 'User not found.');
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id, suspendedAt: suspend ? null : { not: null } },
      data: suspend
        ? { suspendedAt: new Date(), suspendedReason: reason }
        : { suspendedAt: null, suspendedReason: null },
    });
    if (count === 0) throw new AdminError(409, 'Someone already changed this account. Refresh the page.');
    await writeLog(
      tx, req, req.staff!, suspend ? 'Suspended user' : 'Lifted suspension',
      { type: 'user', id, label: user.fullName }, reason
    );
  });
  forgetAccount(id);
}

router.post('/:id/suspend', requires('users.suspend'), handle(async (req) => {
  await changeUser(req, true, reasonOf(req));
  const id = String(req.params.id);
  const open = await prisma.videoCall.findMany({
    where: { endedAt: null, OR: [{ callerId: id }, { sellerId: id }] },
  });
  // Ended as if by the seller, so nobody gets a "missed call" alert for it
  await Promise.all(open.map((call) => finishCall(call, call.sellerId)));
}));

router.post('/:id/restore', requires('users.suspend'), handle((req) => changeUser(req, false)));

export default router;
