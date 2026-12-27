import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { prisma } from '../config/db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { TIERS, isTier, naira, Tier } from '../config/tiers';
import { providerRequest, settlePayment } from '../services/payments';

/** Rejects unknown plan names so a client cannot invent a cheap tier. */
function resolvePlan(plan: unknown): Tier {
  return isTier(plan) ? plan : 'BASIC';
}

const router = Router();

// ============== PLANS ==============

// Served from the backend so pricing lives in one place rather than
// being duplicated into the client bundle.
router.get('/plans', (_req, res) => {
  res.json({
    plans: (Object.keys(TIERS) as Tier[]).map((tier) => ({
      tier,
      ...TIERS[tier],
      priceNaira: naira(TIERS[tier].priceKobo),
    })),
  });
});

// ============== PAYSTACK ==============

router.post('/paystack/initialize', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) {
      res.status(500).json({ error: 'Paystack is not configured on the server' });
      return;
    }

    const { listingId } = req.body;
    const plan = resolvePlan(req.body.plan);
    const amount = TIERS[plan].priceKobo;

    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const reference = `carbank-ps-${crypto.randomUUID()}`;
    const callbackUrl =
      typeof req.body.callbackUrl === 'string' && req.body.callbackUrl.length > 0
        ? req.body.callbackUrl
        : 'carbank://payment-callback';

    const psRes = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: user.email,
        amount,
        reference,
        callback_url: callbackUrl,
      }),
    });
    const psData = (await psRes.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string };
    };

    if (!psRes.ok || !psData.status || !psData.data?.authorization_url) {
      console.error('Paystack initialize error:', psData);
      res.status(502).json({
        error: psData.message || 'Failed to initialize Paystack checkout',
      });
      return;
    }

    await prisma.payment.create({
      data: {
        userId: req.userId!,
        paystackRef: reference,
        amount,
        plan,
        listingId,
      },
    });

    res.json({
      provider: 'paystack',
      reference,
      plan,
      amount,
      email: user.email,
      authorizationUrl: psData.data.authorization_url,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Webhook bodies arrive as raw bytes, because signatures cover the exact bytes. */
function readWebhook(req: Request): { raw: Buffer; body: any } | null {
  if (!Buffer.isBuffer(req.body)) return null;
  try {
    return { raw: req.body, body: JSON.parse(req.body.toString('utf8')) };
  } catch {
    return null;
  }
}

function sameSecret(received: unknown, expected: string): boolean {
  const a = Buffer.from(typeof received === 'string' ? received : '');
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** An error reply makes the provider send the webhook again later. */
async function settleFromWebhook(reference: unknown, res: Response) {
  try {
    if (typeof reference === 'string') await settlePayment(reference);
    res.status(200).send('OK');
  } catch (err) {
    console.error('Webhook could not be settled:', err);
    res.status(500).json({ error: 'Try again later' });
  }
}

router.post('/paystack-webhook', async (req: Request, res: Response) => {
  const hook = readWebhook(req);
  const secret = process.env.PAYSTACK_SECRET_KEY;
  const expected =
    hook && secret ? crypto.createHmac('sha512', secret).update(hook.raw).digest('hex') : null;

  if (!hook || !expected || !sameSecret(req.headers['x-paystack-signature'], expected)) {
    res.status(401).json({ error: 'Invalid signature' });
    return;
  }

  await settleFromWebhook(
    hook.body?.event === 'charge.success' ? hook.body.data?.reference : null,
    res
  );
});

// ============== FLUTTERWAVE ==============

router.post('/flutterwave/initialize', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const secretKey = process.env.FLW_SECRET_KEY;
    if (!secretKey) {
      res.status(500).json({ error: 'Flutterwave is not configured on the server' });
      return;
    }

    const { listingId, callbackUrl } = req.body;
    const plan = resolvePlan(req.body.plan);
    const amountKobo = TIERS[plan].priceKobo;

    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Created here rather than in the app, so the buyer cannot edit the amount
    const txRef = `carbank-flw-${crypto.randomUUID()}`;
    const checkout = await providerRequest('https://api.flutterwave.com/v3/payments', secretKey, {
      tx_ref: txRef,
      // Flutterwave bills in naira, not kobo
      amount: naira(amountKobo),
      currency: 'NGN',
      redirect_url: callbackUrl || 'carbank://payment-callback',
      customer: { email: user.email, name: user.fullName },
      customizations: { title: 'CarBank', description: `CarBank ${TIERS[plan].label} plan` },
    });
    if (checkout?.status !== 'success' || !checkout.data?.link) {
      console.error('Flutterwave initialize error:', checkout?.message);
      res.status(502).json({ error: 'Could not start the Flutterwave checkout' });
      return;
    }

    await prisma.payment.create({
      data: { userId: user.id, paystackRef: txRef, amount: amountKobo, plan, listingId },
    });

    res.json({
      provider: 'flutterwave',
      reference: txRef,
      plan,
      amount: amountKobo,
      email: user.email,
      authorizationUrl: checkout.data.link,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/flutterwave-webhook', async (req: Request, res: Response) => {
  const hook = readWebhook(req);
  const secretHash = process.env.FLW_WEBHOOK_SECRET;
  if (!hook || (secretHash && !sameSecret(req.headers['verif-hash'], secretHash))) {
    res.status(401).json({ error: 'Invalid signature' });
    return;
  }

  // Safe even without a secret hash: the message only says which payment to
  // look up, and Flutterwave itself is then asked whether it was paid
  await settleFromWebhook(
    hook.body?.event === 'charge.completed' ? hook.body.data?.tx_ref : null,
    res
  );
});

// ============== VERIFY (called from mobile after redirect) ==============

router.post('/verify', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const reference = String(req.body.reference ?? '');
    const payment = await prisma.payment.findFirst({
      where: { paystackRef: reference, userId: req.userId! },
      select: { id: true },
    });
    if (!payment) {
      res.status(404).json({ error: 'Payment not found' });
      return;
    }
    res.json({ status: await settlePayment(reference) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
