import 'dotenv/config';
import path from 'path';
import express from 'express';
import cors from 'cors';
import routes from './routes';
import adminRoutes from './admin';
import { ensureBucket } from './services/mediaProcessor';
import { prisma } from './config/db';
import { startCallTimekeeper } from './services/callLifecycle';

const app = express();
const PORT = process.env.PORT || 3000;

app.disable('x-powered-by');
// Behind nginx on the same machine or Docker network, trust it for the
// visitor's real address. Anyone further away cannot fake one.
app.set('trust proxy', 'loopback, uniquelocal');

app.use(cors({ origin: '*' }));

app.use('/api/billing/paystack-webhook', express.raw({ type: 'application/json' }));
app.use('/api/billing/flutterwave-webhook', express.raw({ type: 'application/json' }));

app.use(express.json({ limit: '10mb' }));

app.use('/api/admin', adminRoutes);
app.use('/api', routes);

// The dashboard's pages. Built by `npm run admin:build`.
const ADMIN_SITE = path.join(__dirname, '../admin/dist');
app.use('/admin', (_req, res, next) => {
  res.set({
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' data:; media-src https:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Robots-Tag': 'noindex, nofollow',
  });
  next();
}, express.static(ADMIN_SITE), (_req, res) => {
  res.sendFile(path.join(ADMIN_SITE, 'index.html'), (err) => {
    if (err && !res.headersSent) res.status(503).send('The dashboard is not built yet. Run: npm run admin:build');
  });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

async function start() {
  try {
    await prisma.$connect();
    console.log('Database connected');
  } catch (err) {
    console.error('Database connection failed:', err);
    process.exit(1);
  }

  try {
    await ensureBucket();
    console.log(`S3 bucket "${process.env.S3_BUCKET}" ready`);
  } catch (err) {
    console.warn('S3 bucket init warning:', err);
  }

  startCallTimekeeper();

  app.listen(PORT, () => {
    console.log(`CarBank API running on port ${PORT}`);
  });
}

start();
