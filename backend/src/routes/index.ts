import { Router } from 'express';
import authRoutes from '../controllers/auth.controller';
import listingRoutes from '../controllers/listing.controller';
import callRoutes from '../controllers/call.controller';
import messageRoutes from '../controllers/message.controller';
import billingRoutes from '../controllers/billing.controller';

const router = Router();

router.use('/auth', authRoutes);
router.use('/listings', listingRoutes);
router.use('/calls', callRoutes);
router.use('/messages', messageRoutes);
router.use('/billing', billingRoutes);

export default router;
