import { Router } from 'express';
import type { Payment, Prisma } from '@prisma/client';
import { prisma } from '../config/db';
import { limitsFor, naira } from '../config/tiers';
import { settlePayment } from '../services/payments';
import { AdminError, AdminRequest, handle, requires, writeLog } from './http';
import {
  DAY, EXPORT_LIMIT, PAGE_SIZE, contains, dayStart, paging, pick, searchText, sendCsv,
} from './lists';

const router = Router();

const PROVIDERS: Record<string, string> = { paystack: 'carbank-ps-', flutterwave: 'carbank-flw-' };
const providerOf = (reference: string) =>
  reference.startsWith(PROVIDERS.paystack) ? 'Paystack'
  : reference.startsWith(PROVIDERS.flutterwave) ? 'Flutterwave' : 'Other';

export const paymentRow = (p: Payment) => ({
  id: p.id,
  reference: p.paystackRef,
  provider: providerOf(p.paystackRef),
  plan: p.plan === 'BASIC' ? 'One car' : limitsFor(p.plan === 'PRO' ? 'DEALER' : p.plan).label,
  naira: naira(p.amount),
  paid: p.status === 'success',
  createdAt: p.createdAt,
});

/** Payments store only the user's ID, so their names are looked up separately. */
export async function withPeople(payments: Payment[]) {
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(payments.map((p) => p.userId))] } },
    select: { id: true, fullName: true },
  });
  const names = new Map(users.map((u) => [u.id, u.fullName]));
  return payments.map((p) => ({
    ...paymentRow(p),
    user: { id: p.userId, fullName: names.get(p.userId) ?? 'Deleted user' },
  }));
}

export async function paymentSearch(q: string): Promise<Prisma.PaymentWhereInput> {
  if (!q) return {};
  const people = await prisma.user.findMany({
    where: { OR: [{ fullName: contains(q) }, { email: contains(q) }, { phone: contains(q) }] },
    select: { id: true },
    take: 1000,
  });
  return { OR: [{ paystackRef: contains(q) }, { userId: { in: people.map((u) => u.id) } }] };
}

async function paymentWhere(req: AdminRequest): Promise<Prisma.PaymentWhereInput> {
  const from = dayStart(req.query.from);
  const to = dayStart(req.query.to);
  const prefix = pick(PROVIDERS, req.query.provider);
  const status = pick<Prisma.PaymentWhereInput>(
    { paid: { status: 'success' }, open: { status: { not: 'success' } } }, req.query.filter
  );
  return {
    AND: [
      status ?? {},
      prefix ? { paystackRef: { startsWith: prefix } } : {},
      from ? { createdAt: { gte: from } } : {},
      // Up to the end of the last day
      to ? { createdAt: { lt: new Date(to.getTime() + DAY) } } : {},
      await paymentSearch(searchText(req)),
    ],
  };
}

const NEWEST = [{ createdAt: 'desc' as const }, { id: 'asc' as const }];

router.get('/', handle(async (req) => {
  const { page, ...range } = paging(req);
  const where = await paymentWhere(req);
  const [rows, total, paid, open] = await Promise.all([
    prisma.payment.findMany({ where, ...range, orderBy: NEWEST }),
    prisma.payment.count({ where }),
    prisma.payment.aggregate({ where: { AND: [where, { status: 'success' }] }, _sum: { amount: true }, _count: true }),
    prisma.payment.count({ where: { AND: [where, { status: { not: 'success' } }] } }),
  ]);
  return {
    rows: await withPeople(rows), total, page, pageSize: PAGE_SIZE,
    summary: { paidNaira: naira(paid._sum.amount ?? 0), paid: paid._count, open },
  };
}));

router.get('/export', handle(async (req, res) => {
  const rows = await withPeople(await prisma.payment.findMany({
    where: await paymentWhere(req), take: EXPORT_LIMIT, orderBy: NEWEST,
  }));
  await writeLog(prisma, req, req.staff!, `Downloaded payments (${rows.length} rows)`);
  sendCsv(
    res, 'payments',
    ['Started', 'Customer', 'For', 'Amount (naira)', 'Status', 'Provider', 'Reference'],
    rows.map((p) => [p.createdAt, p.user.fullName, p.plan, p.naira, p.paid ? 'paid' : 'not completed', p.provider, p.reference])
  );
}));

/** Asks Paystack or Flutterwave again, for a customer who says they paid. */
router.post('/:id/recheck', handle(async (req) => {
  const payment = await prisma.payment.findUnique({ where: { id: String(req.params.id) } });
  if (!payment) throw new AdminError(404, 'Payment not found.');
  if (payment.status === 'success') return { result: 'success' };
  let result;
  try {
    result = await settlePayment(payment.paystackRef);
  } catch (err) {
    console.error('Payment recheck failed:', err);
    throw new AdminError(502, `${providerOf(payment.paystackRef)} did not answer. Please try again later.`);
  }
  await writeLog(prisma, req, req.staff!, 'Checked payment with provider', {
    type: 'payment', id: payment.id, label: payment.paystackRef,
  }, { success: 'Paid', pending: 'Not paid', underpaid: 'Paid too little' }[result]);
  return { result };
}));

export default [requires('money.view'), router];
