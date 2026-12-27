import { Router } from 'express';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/db';
import { SOLD, onSale } from '../services/listingStatus';
import { AdminError, AdminRequest, allowed, handle, requires, writeLog } from './http';
import {
  EXPORT_LIMIT, PAGE_SIZE, contains, paging, phoneText, pick, reasonOf, searchText, sendCsv,
} from './lists';

const router = Router();

type CarState = {
  removedAt: Date | null; isActive: boolean; expiresAt: Date; seller: { suspendedAt: Date | null };
};
function carStatus(car: CarState) {
  if (car.removedAt) return 'removed';
  if (!car.isActive) return car.expiresAt.getTime() === SOLD.getTime() ? 'sold' : 'unpaid';
  if (car.expiresAt <= new Date()) return 'expired';
  return car.seller.suspendedAt ? 'hidden' : 'live';
}

export const toCheck = (): Prisma.CarListingWhereInput => ({ ...onSale(), reviewedAt: null });

const FILTERS: Record<string, () => Prisma.CarListingWhereInput> = {
  live: onSale,
  unchecked: toCheck,
  removed: () => ({ removedAt: { not: null } }),
  unpaid: () => ({ isActive: false, expiresAt: { not: SOLD }, removedAt: null }),
  sold: () => ({ isActive: false, expiresAt: SOLD, removedAt: null }),
  expired: () => ({ isActive: true, expiresAt: { lte: new Date() }, removedAt: null }),
};

export const carName = (c: { year: number; make: string; model: string }) =>
  `${c.year} ${c.make} ${c.model}`;

export const CAR_ROW = {
  id: true, year: true, make: true, model: true, priceNaira: true, state: true, createdAt: true,
  isActive: true, expiresAt: true, removedAt: true, reviewedAt: true, exteriorVideoUrl: true,
  seller: { select: { id: true, fullName: true, suspendedAt: true } },
} satisfies Prisma.CarListingSelect;

export const carRow = (c: Prisma.CarListingGetPayload<{ select: typeof CAR_ROW }>) => ({
  id: c.id,
  name: carName(c),
  priceNaira: c.priceNaira.toString(),
  state: c.state,
  createdAt: c.createdAt,
  status: carStatus(c),
  checked: c.reviewedAt !== null,
  video: c.exteriorVideoUrl,
  seller: { id: c.seller.id, fullName: c.seller.fullName },
});

/** Every word must match something, so "2018 camry lekki" works. */
export const carSearch = (req: AdminRequest): Prisma.CarListingWhereInput[] =>
  searchText(req).split(/\s+/).filter(Boolean).slice(0, 6).map((w) => ({
    OR: [
      { make: contains(w) },
      { model: contains(w) },
      { state: contains(w) },
      { seller: { fullName: contains(w) } },
      ...(/^\d{4}$/.test(w) ? [{ year: Number(w) }] : []),
      ...(allowed(req, 'cars.vin') ? [{ vinRaw: w.toUpperCase() }] : []),
    ],
  }));

const carWhere = (req: AdminRequest): Prisma.CarListingWhereInput => ({
  AND: [pick(FILTERS, req.query.filter)?.() ?? {}, ...carSearch(req)],
});

const NEWEST = [{ createdAt: 'desc' as const }, { id: 'asc' as const }];

router.get('/', requires('cars.view'), handle(async (req) => {
  const { page, ...range } = paging(req);
  const where = carWhere(req);
  const [rows, total] = await Promise.all([
    prisma.carListing.findMany({ where, ...range, select: CAR_ROW, orderBy: NEWEST }),
    prisma.carListing.count({ where }),
  ]);
  return { rows: rows.map(carRow), total, page, pageSize: PAGE_SIZE };
}));

router.get('/export', requires('cars.export'), handle(async (req, res) => {
  const rows = await prisma.carListing.findMany({
    where: carWhere(req),
    take: EXPORT_LIMIT,
    orderBy: NEWEST,
    include: { seller: { select: { fullName: true, phone: true, suspendedAt: true } } },
  });
  await writeLog(prisma, req, req.staff!, `Downloaded car list (${rows.length} rows)`);
  sendCsv(
    res, 'cars',
    ['Car', 'VIN', 'Price (naira)', 'Status', 'Approved', 'Mileage (km)', 'State', 'LGA', 'Seller', 'Seller phone', 'Added', 'Ends', 'Reason removed'],
    rows.map((c) => {
      const status = carStatus(c);
      return [
        carName(c), c.vinRaw, Number(c.priceNaira), status, c.reviewedAt ? 'yes' : 'no', c.mileageKm, c.state,
        c.lga, c.seller.fullName, phoneText(c.seller.phone), c.createdAt, status === 'sold' ? null : c.expiresAt, c.removedReason,
      ];
    })
  );
}));

const DETAILS = {
  seller: { select: { id: true, fullName: true, phone: true, email: true, suspendedAt: true } },
  _count: { select: { calls: true, messages: true } },
} satisfies Prisma.CarListingInclude;

function carDetails(req: AdminRequest, row: Prisma.CarListingGetPayload<{ include: typeof DETAILS }>) {
  const { vinRaw, vinHash, priceNaira, _count, ...car } = row;
  const { suspendedAt, ...seller } = car.seller;
  return {
    ...car,
    seller: { ...seller, suspended: suspendedAt !== null },
    name: carName(car),
    status: carStatus(car),
    priceNaira: priceNaira.toString(),
    vin: allowed(req, 'cars.vin') ? vinRaw : null,
    calls: _count.calls,
    messages: _count.messages,
  };
}

/** The longest-waiting car nobody has checked. `after` moves past one that was skipped. */
router.get('/next', requires('cars.moderate'), handle(async (req) => {
  const last = typeof req.query.after === 'string'
    ? await prisma.carListing.findUnique({ where: { id: req.query.after }, select: { id: true, createdAt: true } })
    : null;
  const [car, left] = await Promise.all([
    prisma.carListing.findFirst({
      where: {
        ...toCheck(),
        ...(last && {
          OR: [{ createdAt: { gt: last.createdAt } }, { createdAt: last.createdAt, id: { gt: last.id } }],
        }),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: DETAILS,
    }),
    prisma.carListing.count({ where: toCheck() }),
  ]);
  return { car: car && carDetails(req, car), left };
}));

const CHANGES = {
  check: { from: { reviewedAt: null }, log: 'Approved car' },
  remove: { from: { removedAt: null }, log: 'Removed car' },
  restore: { from: { removedAt: { not: null } }, log: 'Put car back' },
} satisfies Record<string, { from: Prisma.CarListingWhereInput; log: string }>;

/**
 * Applies a change to each car it still fits, so double clicks and cars a
 * colleague just handled are neither changed nor logged twice.
 */
async function changeCars(req: AdminRequest, kind: keyof typeof CHANGES, ids: string[], reason?: string) {
  const { from, log } = CHANGES[kind];
  const now = new Date();
  const data = {
    check: { reviewedAt: now },
    remove: { removedAt: now, removedReason: reason, reviewedAt: now },
    restore: { removedAt: null, removedReason: null },
  }[kind];
  return prisma.$transaction(async (tx) => {
    const cars = await tx.carListing.findMany({
      where: { id: { in: ids } },
      select: { id: true, year: true, make: true, model: true },
    });
    let changed = 0;
    for (const car of cars) {
      const { count } = await tx.carListing.updateMany({ where: { ...from, id: car.id }, data });
      if (count === 0) continue;
      changed++;
      await writeLog(tx, req, req.staff!, log, { type: 'car', id: car.id, label: carName(car) }, reason);
    }
    return { found: cars.length, changed };
  }, { timeout: 60_000 });
}

router.post('/bulk', requires('cars.moderate'), handle(async (req) => {
  const { action, ids } = z.object({
    action: z.enum(['check', 'remove']),
    ids: z.array(z.string()).min(1, 'Select at least one car.').max(PAGE_SIZE),
  }).parse(req.body);
  const reason = action === 'remove' ? reasonOf(req) : undefined;
  const { changed } = await changeCars(req, action, [...new Set(ids)], reason);
  return { changed };
}));

router.get('/:id', requires('cars.view'), handle(async (req) => {
  const car = await prisma.carListing.findUnique({ where: { id: String(req.params.id) }, include: DETAILS });
  if (!car) throw new AdminError(404, 'Car not found.');
  return { car: carDetails(req, car) };
}));

for (const kind of Object.keys(CHANGES) as (keyof typeof CHANGES)[]) {
  router.post(`/:id/${kind}`, requires('cars.moderate'), handle(async (req) => {
    const reason = kind === 'remove' ? reasonOf(req) : undefined;
    const { found, changed } = await changeCars(req, kind, [String(req.params.id)], reason);
    if (found === 0) throw new AdminError(404, 'Car not found.');
    if (changed === 0) throw new AdminError(409, 'Someone already changed this car. Refresh the page.');
  }));
}

export default router;
