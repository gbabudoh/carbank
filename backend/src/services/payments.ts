import { prisma } from '../config/db';
import { TIERS, isTier } from '../config/tiers';

export type PaymentResult = 'success' | 'pending' | 'underpaid';

interface Charge {
  paid: boolean;
  amountKobo: number;
  currency: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export async function providerRequest(url: string, secret: string, body?: unknown): Promise<any> {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  // Outages must surface as errors, so a webhook is retried later. A 4xx is
  // a normal answer here: it is how both say "no such payment yet".
  if (res.status >= 500 || res.status === 401 || res.status === 429) {
    throw new Error(`Payment provider answered ${res.status}`);
  }
  return res.json();
}

/** Asks the provider itself what was paid. */
async function lookUpCharge(reference: string): Promise<Charge | null> {
  const ref = encodeURIComponent(reference);

  if (reference.startsWith('carbank-ps-')) {
    const { data } = await providerRequest(
      `https://api.paystack.co/transaction/verify/${ref}`,
      process.env.PAYSTACK_SECRET_KEY!
    );
    if (data?.reference !== reference) return null;
    return { paid: data.status === 'success', amountKobo: data.amount, currency: data.currency };
  }

  if (reference.startsWith('carbank-flw-')) {
    const { data } = await providerRequest(
      `https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${ref}`,
      process.env.FLW_SECRET_KEY!
    );
    if (data?.tx_ref !== reference) return null;
    return {
      paid: data.status === 'successful',
      // Flutterwave reports naira
      amountKobo: Math.round(data.amount * 100),
      currency: data.currency,
    };
  }

  return null;
}

/**
 * The only way a payment is accepted. Used by the app after checkout and by
 * both webhooks, none of which are trusted to say what was paid.
 */
export async function settlePayment(reference: string): Promise<PaymentResult> {
  const payment = await prisma.payment.findUnique({ where: { paystackRef: reference } });
  if (!payment) return 'pending';
  if (payment.status === 'success') return 'success';

  const charge = await lookUpCharge(reference);
  if (!charge?.paid) return 'pending';
  if (charge.currency !== 'NGN' || !(charge.amountKobo >= payment.amount)) {
    console.warn(
      `Payment ${reference} refused: got ${charge.amountKobo} ${charge.currency}, expected ${payment.amount} NGN (kobo)`
    );
    return 'underpaid';
  }

  await prisma.$transaction(async (tx) => {
    // The app and the webhook often arrive together; only one may pass here,
    // or a single payment would add two months. If anything below fails this
    // is undone too, so the payment can be settled again.
    const { count } = await tx.payment.updateMany({
      where: { id: payment.id, status: { not: 'success' } },
      data: { status: 'success' },
    });
    if (count === 0) return;

    const plan = isTier(payment.plan) ? payment.plan : 'BASIC';

    if (payment.listingId) {
      await tx.carListing.updateMany({
        where: { id: payment.listingId, sellerId: payment.userId },
        data: {
          isActive: true,
          // Counted from payment, so paying late does not cost listing days
          expiresAt: new Date(Date.now() + TIERS[plan].listingDays * DAY_MS),
        },
      });
    }

    // Any monthly plan grants its tier; BASIC is per-listing and grants none.
    if (TIERS[plan].billing === 'monthly') {
      const user = await tx.user.findUnique({
        where: { id: payment.userId },
        select: { proExpiresAt: true },
      });
      // Extend from the existing expiry when it is still in the future, so
      // renewing early adds a month rather than discarding the remainder.
      const base = Math.max(user?.proExpiresAt?.getTime() ?? 0, Date.now());
      await tx.user.update({
        where: { id: payment.userId },
        data: { tier: plan, proExpiresAt: new Date(base + 30 * DAY_MS) },
      });
    }
  });
  return 'success';
}
