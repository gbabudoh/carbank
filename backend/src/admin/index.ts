import { Router } from 'express';
import authRoutes, { publicStaff, requireStaff } from './auth';
import carRoutes from './cars';
import { handle } from './http';
import overviewRoutes from './overview';
import paymentRoutes from './payments';
import staffRoutes from './staff';
import userRoutes from './users';

const router = Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  // Another website can neither send this header nor read our replies, so
  // it cannot make a signed-in staff member's browser change anything
  if (req.method !== 'GET' && req.get('X-CarBank-Admin') !== '1') {
    res.status(403).json({ error: 'Request refused.' });
    return;
  }
  next();
});
router.use('/auth', authRoutes);
router.use(requireStaff);

router.get('/me', handle(async (req) => ({ staff: publicStaff(req.staff!) })));
router.use(overviewRoutes);
router.use('/cars', carRoutes);
router.use('/users', userRoutes);
router.use('/payments', paymentRoutes);
router.use(staffRoutes);

router.use((_req, res) => { res.status(404).json({ error: 'Not found.' }); });

export default router;
