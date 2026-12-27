import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import routes from './routes';
import { ensureBucket } from './services/mediaProcessor';
import { prisma } from './config/db';
import { startCallTimekeeper } from './services/callLifecycle';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: '*' }));

app.use('/api/billing/paystack-webhook', express.raw({ type: 'application/json' }));
app.use('/api/billing/flutterwave-webhook', express.raw({ type: 'application/json' }));

app.use(express.json({ limit: '10mb' }));

app.use('/api', routes);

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
