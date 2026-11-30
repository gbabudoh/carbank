import { Router, Response } from 'express';
import { prisma } from '../config/db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { createLiveKitToken, livekitUrl } from '../config/livekit';
import crypto from 'crypto';

const router = Router();

router.post('/initiate', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const { listingId } = req.body;
    const listing = await prisma.carListing.findUnique({
      where: { id: listingId },
      include: { seller: { select: { id: true, fullName: true } } },
    });

    if (!listing) {
      res.status(404).json({ error: 'Listing not found' });
      return;
    }

    const roomName = `call-${crypto.randomUUID()}`;

    const call = await prisma.videoCall.create({
      data: {
        listingId,
        callerId: req.userId!,
        sellerId: listing.sellerId,
        roomName,
      },
    });

    const callerToken = await createLiveKitToken(roomName, req.userId!, 'Buyer');

    res.json({
      callId: call.id,
      roomName,
      token: callerToken,
      livekitUrl,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.get('/join/:roomName', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const call = await prisma.videoCall.findUnique({
      where: { roomName: req.params.roomName },
    });

    if (!call) {
      res.status(404).json({ error: 'Call not found' });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    const token = await createLiveKitToken(call.roomName, req.userId!, user?.fullName || 'User');

    res.json({ token, livekitUrl, callId: call.id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/end/:callId', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const call = await prisma.videoCall.update({
      where: { id: req.params.callId },
      data: { endedAt: new Date(), completed: true },
    });
    res.json({ call });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});

export default router;
