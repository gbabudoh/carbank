import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { prisma } from '../config/db';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

// ============== PAYSTACK ==============

router.post('/paystack/initialize', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { plan, listingId } = req.body;
    const amount = plan === 'PRO' ? 200000 : 50000; // kobo

    const reference = `carbank-ps-${crypto.randomUUID()}`;
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });

    await prisma.payment.create({
      data: {
        userId: req.userId!,
        paystackRef: reference,
        amount,
        plan: plan === 'PRO' ? 'PRO' : 'BASIC',
        listingId,
      },
    });

    res.json({
      provider: 'paystack',
      reference,
      amount,
      email: user?.email,
      publicKey: process.env.PAYSTACK_SECRET_KEY!.replace('sk_', 'pk_'),
      authorizationUrl: `https://checkout.paystack.com/${reference}`,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/paystack-webhook', async (req: Request, res: Response) => {
  const hash = crypto
    .createHmac('sha512', process.env.PAYSTACK_SECRET_KEY!)
    .update(typeof req.body === 'string' ? req.body : JSON.stringify(req.body))
    .digest('hex');

  if (hash !== req.headers['x-paystack-signature']) {
    res.status(401).json({ error: 'Invalid signature' });
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const { event, data } = body;

  if (event === 'charge.success') {
    await handlePaymentSuccess(data.reference);
  }

  res.status(200).send('OK');
});

// ============== FLUTTERWAVE ==============

router.post('/flutterwave/initialize', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { plan, listingId } = req.body;
    const amount = plan === 'PRO' ? 2000 : 500; // naira

    const txRef = `carbank-flw-${crypto.randomUUID()}`;
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });

    await prisma.payment.create({
      data: {
        userId: req.userId!,
        paystackRef: txRef,
        amount: amount * 100,
        plan: plan === 'PRO' ? 'PRO' : 'BASIC',
        listingId,
      },
    });

    res.json({
      provider: 'flutterwave',
      txRef,
      amount,
      currency: 'NGN',
      email: user?.email,
      publicKey: process.env.FLW_PUBLIC_KEY,
      redirectUrl: 'carbank://payment-callback',
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/flutterwave-webhook', async (req: Request, res: Response) => {
  const secretHash = process.env.FLW_WEBHOOK_SECRET;
  if (secretHash && req.headers['verif-hash'] !== secretHash) {
    res.status(401).json({ error: 'Invalid signature' });
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;

  if (body.event === 'charge.completed' && body.data?.status === 'successful') {
    const txRef = body.data.tx_ref;
    await handlePaymentSuccess(txRef);
  }

  res.status(200).send('OK');
});

// ============== VERIFY (called from mobile after redirect) ==============

router.post('/verify', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { reference } = req.body;

    const payment = await prisma.payment.findUnique({
      where: { paystackRef: reference },
    });

    if (!payment) {
      res.status(404).json({ error: 'Payment not found' });
      return;
    }

    if (payment.status === 'success') {
      res.json({ status: 'success', payment });
      return;
    }

    // Try verifying with Paystack
    if (reference.startsWith('carbank-ps-')) {
      const response = await fetch(`https://api.paystack.co/transaction/verify/${reference}`, {
        headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` },
      });
      const result = await response.json() as any;

      if (result.data?.status === 'success') {
        await handlePaymentSuccess(reference);
        res.json({ status: 'success' });
        return;
      }
    }

    // Try verifying with Flutterwave
    if (reference.startsWith('carbank-flw-')) {
      const response = await fetch(`https://api.flutterwave.com/v3/transactions/verify_by_reference?tx_ref=${reference}`, {
        headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}` },
      });
      const result = await response.json() as any;

      if (result.data?.status === 'successful') {
        await handlePaymentSuccess(reference);
        res.json({ status: 'success' });
        return;
      }
    }

    res.json({ status: payment.status });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

// ============== SHARED LOGIC ==============

async function handlePaymentSuccess(reference: string) {
  const payment = await prisma.payment.findUnique({
    where: { paystackRef: reference },
  });

  if (!payment || payment.status === 'success') return;

  await prisma.payment.update({
    where: { id: payment.id },
    data: { status: 'success' },
  });

  if (payment.listingId) {
    await prisma.carListing.update({
      where: { id: payment.listingId },
      data: { isActive: true },
    });
  }

  if (payment.plan === 'PRO') {
    await prisma.user.update({
      where: { id: payment.userId },
      data: {
        tier: 'PRO',
        proExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });
  }
}

export default router;
