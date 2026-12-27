import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { naira } from '../config/tiers';
import { onSale } from '../services/listingStatus';
import { CAR_ROW, carRow, carSearch, toCheck } from './cars';
import { allowed, handle } from './http';
import { DAY, lagosDay, lagosMidnight, lagosMonthStart, searchText } from './lists';
import { paymentSearch, withPeople } from './payments';
import { onPaidPlan, planOf, userSearch } from './users';

const router = Router();

/** For the menu, on every page. */
router.get('/counts', handle(async (req) => ({
  toCheck: allowed(req, 'cars.moderate') ? await prisma.carListing.count({ where: toCheck() }) : 0,
})));

/** How things stand now, and what someone should deal with. */
router.get('/overview', handle(async (req) => {
  const cars = allowed(req, 'cars.moderate');
  const money = allowed(req, 'money.view');
  const paid = { status: 'success', createdAt: { gte: lagosMonthStart() } };
  // Older than an hour, so people still at the checkout are left alone
  const stuck = {
    status: { not: 'success' },
    createdAt: { gte: new Date(Date.now() - 7 * DAY), lt: new Date(Date.now() - DAY / 24) },
  };
  const ending = {
    ...onPaidPlan(),
    proExpiresAt: { gt: new Date(), lt: new Date(Date.now() + 7 * DAY) },
  };
  const [
    users, suspended, dealers, liveCars, removed, income,
    waiting, waitingCars, stuckCount, stuckPayments, endingCount, endingUsers,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { suspendedAt: { not: null } } }),
    prisma.user.count({ where: onPaidPlan() }),
    prisma.carListing.count({ where: onSale() }),
    prisma.carListing.count({ where: { removedAt: { not: null } } }),
    money ? prisma.payment.aggregate({ where: paid, _sum: { amount: true }, _count: true }) : null,
    cars ? prisma.carListing.count({ where: toCheck() }) : 0,
    cars
      ? prisma.carListing.findMany({ where: toCheck(), select: CAR_ROW, orderBy: { createdAt: 'asc' }, take: 4 })
      : [],
    money ? prisma.payment.count({ where: stuck }) : 0,
    money ? prisma.payment.findMany({ where: stuck, orderBy: { createdAt: 'desc' }, take: 4 }) : [],
    prisma.user.count({ where: ending }),
    prisma.user.findMany({
      where: ending,
      select: { id: true, fullName: true, tier: true, proExpiresAt: true },
      orderBy: { proExpiresAt: 'asc' },
      take: 4,
    }),
  ]);
  return {
    users, suspended, dealers, liveCars, removed,
    income: income && { naira: naira(income._sum.amount ?? 0), payments: income._count },
    attention: {
      cars: cars ? { count: waiting, rows: waitingCars.map(carRow) } : null,
      payments: money ? { count: stuckCount, rows: await withPeople(stuckPayments) } : null,
      plans: {
        count: endingCount,
        rows: endingUsers.map((u) => ({ id: u.id, fullName: u.fullName, plan: planOf(u), endsAt: u.proExpiresAt })),
      },
    },
  };
}));

/** Columns hold UTC without saying so; this stops the database guessing its own time zone. */
const utc = (date: Date) => Prisma.sql`${date.toISOString().slice(0, -1)}::timestamp`;

/** Day by day, against the same length of time just before. */
router.get('/trends', handle(async (req) => {
  const days = [7, 30, 90].find((n) => String(n) === req.query.days) ?? 30;
  const start = lagosMidnight(days - 1);
  const before = new Date(start.getTime() - days * DAY);
  // Today is not over, so the earlier period stops at this same time of day
  const beforeEnd = new Date(Date.now() - days * DAY);
  const dates = Array.from({ length: days }, (_, i) => lagosDay(new Date(start.getTime() + i * DAY)));

  const series = async (table: string, column: string, value = 'count(*)', where = 'true') => {
    const at = Prisma.raw(`"${column}"`);
    const from = Prisma.sql`${Prisma.raw(`"${table}"`)} WHERE ${Prisma.raw(where)}`;
    const sum = Prisma.raw(`coalesce(${value}, 0)::float8`);
    const [byDay, [previous]] = await Promise.all([
      prisma.$queryRaw<{ day: string; n: number }[]>`
        SELECT to_char(${at} + interval '1 hour', 'YYYY-MM-DD') AS day, ${sum} AS n
        FROM ${from} AND ${at} >= ${utc(start)} GROUP BY 1`,
      prisma.$queryRaw<{ n: number }[]>`
        SELECT ${sum} AS n FROM ${from} AND ${at} >= ${utc(before)} AND ${at} < ${utc(beforeEnd)}`,
    ]);
    const found = new Map(byDay.map((r) => [r.day, r.n]));
    const values = dates.map((d) => found.get(d) ?? 0);
    return { values, total: values.reduce((a, b) => a + b, 0), previous: previous.n };
  };

  const [income, users, cars, calls] = await Promise.all([
    allowed(req, 'money.view') ? series('Payment', 'createdAt', 'sum(amount) / 100.0', `status = 'success'`) : null,
    series('User', 'createdAt'),
    series('CarListing', 'createdAt'),
    series('VideoCall', 'startedAt'),
  ]);
  return { days, dates, income, users, cars, calls };
}));

/** The search box at the top of every page. */
router.get('/search', handle(async (req) => {
  const q = searchText(req);
  if (q.length < 2) return { cars: [], users: [], payments: [] };
  const take = 5;
  const orderBy = { createdAt: 'desc' as const };
  const [cars, users, payments] = await Promise.all([
    allowed(req, 'cars.view')
      ? prisma.carListing.findMany({ where: { AND: carSearch(req) }, select: CAR_ROW, orderBy, take })
      : [],
    allowed(req, 'users.view')
      ? prisma.user.findMany({ where: userSearch(q), select: { id: true, fullName: true, email: true }, orderBy, take })
      : [],
    allowed(req, 'money.view') ? prisma.payment.findMany({ where: await paymentSearch(q), orderBy, take }) : [],
  ]);
  return { cars: cars.map(carRow), users, payments: await withPeople(payments) };
}));

export default router;
