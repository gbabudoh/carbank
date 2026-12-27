import crypto from 'crypto';
import express, { NextFunction, Request, Response, Router } from 'express';
import { prisma } from '../config/db';
import { authenticate, AuthRequest } from '../middleware/auth';
import { avatarPicture } from '../services/avatarPicture';
import { deleteStored, savePicture } from '../services/mediaProcessor';

const router = Router();

/** Points the account at its new picture, then clears the old one from storage. */
async function replaceAvatar(userId: string, avatarUrl: string | null) {
  const before = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { avatarUrl: true } });
  await prisma.user.update({ where: { id: userId }, data: { avatarUrl } });
  if (before.avatarUrl) {
    await deleteStored(before.avatarUrl).catch((err) => console.warn('Old picture not deleted:', err));
  }
}

// Keep the size in step with mobile/components/profile/AvatarSheet.tsx
router.post('/', authenticate, express.raw({ type: 'image/*', limit: '10mb' }), async (req: AuthRequest, res: Response) => {
  try {
    const jpeg = Buffer.isBuffer(req.body)
      ? await avatarPicture(req.body, req.query.fit === 'contain' ? 'contain' : 'cover')
      : null;
    if (!jpeg) {
      res.status(400).json({ error: 'We could not read that picture. Please use a JPG or PNG.' });
      return;
    }
    const avatarUrl = await savePicture(`avatars/${req.userId!}/${crypto.randomUUID()}.jpg`, jpeg);
    await replaceAvatar(req.userId!, avatarUrl);
    res.json({ avatarUrl });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not save your picture. Please try again.' });
  }
});

router.delete('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    await replaceAvatar(req.userId!, null);
    res.json({ avatarUrl: null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not remove your picture. Please try again.' });
  }
});

router.use((err: { status?: number }, _req: Request, res: Response, next: NextFunction) => {
  if (err.status !== 413) return next(err);
  res.status(413).json({ error: 'That picture is too big. The limit is 10 MB.' });
});

export default router;
