import { Router, Response } from 'express';
import crypto from 'crypto';
import { prisma } from '../config/db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { createLiveKitToken, livekitUrl, participantCount } from '../config/livekit';
import {
  MAX_CALL_SECONDS, RING_SECONDS, activeWhere, describeCall, finishCall, ringingWhere,
} from '../services/callLifecycle';
import { onSale } from '../services/listingStatus';
import { alertIncomingCall, isPushToken } from '../services/push';

const router = Router();

/** A call is only visible to the two people on it. */
function findOwnCall(id: string, userId: string) {
  return prisma.videoCall.findFirst({
    where: { id, OR: [{ callerId: userId }, { sellerId: userId }] },
  });
}

/** True if someone is really on a call, clearing away any that were abandoned. */
async function isBusy(userId: string): Promise<boolean> {
  const active = await prisma.videoCall.findMany({
    where: { ...activeWhere(), OR: [{ callerId: userId }, { sellerId: userId }] },
  });
  for (const call of active) {
    if ((await participantCount(call.roomName)) >= 2) return true;
    // Just answered: the second person may still be connecting
    if (Date.now() - call.startedAt.getTime() < 20_000) return true;
    await finishCall(call);
  }
  return false;
}

router.post('/initiate', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId!;
    const listing = await prisma.carListing.findFirst({
      where: { ...onSale(), id: String(req.body.listingId) },
      include: { seller: { select: { id: true, fullName: true } } },
    });
    if (!listing) {
      res.status(404).json({ error: 'This car is no longer listed.' });
      return;
    }
    if (listing.sellerId === userId) {
      res.status(400).json({ error: 'This is your own car, so there is no one to call.' });
      return;
    }

    // Starting again replaces whatever this buyer had open, e.g. after a refresh
    const previous = await prisma.videoCall.findMany({ where: { callerId: userId, endedAt: null } });
    await Promise.all(previous.map((call) => finishCall(call, userId)));

    const sellerRinging = await prisma.videoCall.count({
      where: { ...ringingWhere(), sellerId: listing.sellerId },
    });
    if (sellerRinging > 0 || (await isBusy(listing.sellerId))) {
      res.status(409).json({ error: `${listing.seller.fullName} is on another call. Please try again soon.` });
      return;
    }

    const caller = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } });
    const roomName = `call-${crypto.randomUUID()}`;
    const token = await createLiveKitToken(
      roomName, userId, caller?.fullName ?? 'Buyer', RING_SECONDS + MAX_CALL_SECONDS
    );
    const call = await prisma.videoCall.create({
      data: { listingId: listing.id, callerId: userId, sellerId: listing.sellerId, roomName },
    });
    alertIncomingCall(call.id);

    res.json({
      callId: call.id,
      token,
      livekitUrl,
      otherName: listing.seller.fullName,
      ...describeCall(call),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

/** The call currently ringing for this seller, if any. Polled by the app. */
router.get('/incoming', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const call = await prisma.videoCall.findFirst({
      where: { ...ringingWhere(), sellerId: req.userId! },
      include: { listing: { select: { id: true, year: true, make: true, model: true } } },
      orderBy: { startedAt: 'desc' },
    });
    if (!call) {
      res.json({ call: null });
      return;
    }
    const caller = await prisma.user.findUnique({
      where: { id: call.callerId },
      select: { fullName: true },
    });
    res.json({
      call: { id: call.id, callerName: caller?.fullName ?? 'A buyer', listing: call.listing },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/answer/:callId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params.callId);
    const sellerId = req.userId!;

    // Conditional, so a call that just stopped ringing cannot be revived
    await prisma.videoCall.updateMany({
      where: { id, sellerId, ...ringingWhere() },
      data: { completed: true, startedAt: new Date() },
    });

    // Also reached by a seller reopening a call they already answered
    const call = await prisma.videoCall.findFirst({ where: { id, sellerId } });
    const state = call && describeCall(call);
    if (!call || state?.status !== 'active') {
      res.status(410).json({ error: 'This call has ended.' });
      return;
    }

    const [seller, caller] = await Promise.all(
      [sellerId, call.callerId].map((userId) =>
        prisma.user.findUnique({ where: { id: userId }, select: { fullName: true } })
      )
    );
    res.json({
      callId: call.id,
      token: await createLiveKitToken(
        call.roomName, sellerId, seller?.fullName ?? 'Seller', state.secondsLeft
      ),
      livekitUrl,
      otherName: caller?.fullName ?? 'Buyer',
      ...state,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/status/:callId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const call = await findOwnCall(String(req.params.callId), req.userId!);
    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }
    res.json({ ...describeCall(call), answered: call.completed });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Hang up, cancel or decline: all end the call for both people. */
router.post('/end/:callId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const call = await findOwnCall(String(req.params.callId), req.userId!);
    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }
    await finishCall(call, req.userId);
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

/** Registers a phone to ring for this user, taking it over from any other. */
router.post('/device', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { token } = req.body;
    if (!isPushToken(token)) {
      res.status(400).json({ error: 'Invalid device' });
      return;
    }
    const userId = req.userId!;
    await prisma.pushDevice.upsert({
      where: { token },
      create: { token, userId },
      update: { userId },
    });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/device/remove', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    await prisma.pushDevice.deleteMany({
      where: { token: String(req.body.token), userId: req.userId! },
    });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
