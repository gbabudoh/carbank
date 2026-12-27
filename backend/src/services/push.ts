import { prisma } from '../config/db';
import { RING_SECONDS } from './callLifecycle';

/**
 * Alerts a seller's phones to calls while the app is closed, through Expo's
 * push service (which passes them on to Google and Apple).
 * Alerts are a bonus on top of the call: nothing here may ever throw.
 */
const EXPO_API = 'https://exp.host/--/api/v2/push';
const MAX_DEVICES = 10;
const RECEIPT_DELAY_MS = 15 * 60 * 1000;
const PUSH_TOKEN = /^Expo(nent)?PushToken\[[\w-]{1,100}\]$/;

export const isPushToken = (value: unknown): value is string =>
  typeof value === 'string' && PUSH_TOKEN.test(value);

interface Alert {
  title: string;
  body: string;
  /** Must match a channel the app creates (mobile/services/callAlerts.native.ts). */
  channelId: 'calls' | 'missed-calls';
  sound: string;
  ttl: number;
  data: { type: 'call' | 'missed'; callId: string };
}

interface PushResult {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

async function expo<T>(path: string, body: unknown): Promise<T> {
  const token = process.env.EXPO_ACCESS_TOKEN;
  const res = await fetch(`${EXPO_API}/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Expo push ${path}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return ((await res.json()) as { data: T }).data;
}

/** Logs a failure, and forgets phones that no longer have the app. */
async function handleFailure(token: string, result: PushResult): Promise<void> {
  if (result.status === 'ok') return;
  if (result.details?.error === 'DeviceNotRegistered') {
    await prisma.pushDevice.deleteMany({ where: { token } });
    return;
  }
  console.error('Call alert not delivered:', result.details?.error, result.message);
}

async function checkReceipts(tokenByReceipt: Map<string, string>): Promise<void> {
  const receipts = await expo<Record<string, PushResult>>('getReceipts', {
    ids: [...tokenByReceipt.keys()],
  });
  for (const [id, receipt] of Object.entries(receipts)) {
    await handleFailure(tokenByReceipt.get(id)!, receipt);
  }
}

async function sendToUser(userId: string, alert: Alert): Promise<void> {
  const devices = await prisma.pushDevice.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    take: MAX_DEVICES,
  });
  if (devices.length === 0) return;

  // The same tag for both alerts of a call, so "missed" replaces "ringing"
  const tag = `call-${alert.data.callId}`;
  const results = await expo<PushResult[]>(
    'send',
    devices.map(({ token }) => ({
      ...alert, to: token, priority: 'high', tag, collapseId: tag,
    }))
  );

  const tokenByReceipt = new Map<string, string>();
  for (const [i, result] of results.entries()) {
    if (result.id) tokenByReceipt.set(result.id, devices[i].token);
    await handleFailure(devices[i].token, result);
  }
  if (tokenByReceipt.size > 0) {
    setTimeout(() => {
      checkReceipts(tokenByReceipt).catch((err) => console.error('Call alert receipts:', err));
    }, RECEIPT_DELAY_MS).unref();
  }
}

/** Ringing alerts still being sent, so a "missed" one never overtakes them. */
const sending = new Map<string, Promise<void>>();

async function describe(callId: string) {
  const call = await prisma.videoCall.findUnique({
    where: { id: callId },
    include: { listing: { select: { year: true, make: true, model: true } } },
  });
  if (!call) return null;
  const caller = await prisma.user.findUnique({
    where: { id: call.callerId },
    select: { fullName: true },
  });
  const { year, make, model } = call.listing;
  return { call, caller: caller?.fullName ?? 'A buyer', car: `${year} ${make} ${model}` };
}

export function alertIncomingCall(callId: string): void {
  const work = (async () => {
    const info = await describe(callId);
    if (!info || info.call.endedAt) return;
    await sendToUser(info.call.sellerId, {
      title: `${info.caller} is video calling you`,
      body: `About your ${info.car}. Tap to answer.`,
      channelId: 'calls',
      sound: 'call_ring.wav',
      // A phone that was offline must not start ringing after the buyer gave up
      ttl: RING_SECONDS,
      data: { type: 'call', callId },
    });
  })()
    .catch((err) => console.error('Incoming call alert failed:', err))
    .finally(() => sending.delete(callId));
  sending.set(callId, work);
}

/** Does nothing if the seller answered, or ended the call themselves. */
export async function alertMissedCall(callId: string, endedBy?: string): Promise<void> {
  try {
    await sending.get(callId);
    const info = await describe(callId);
    if (!info || info.call.completed || info.call.sellerId === endedBy) return;
    await sendToUser(info.call.sellerId, {
      title: `Missed video call from ${info.caller}`,
      body: `They wanted to see your ${info.car}.`,
      channelId: 'missed-calls',
      sound: 'default',
      ttl: 24 * 60 * 60,
      data: { type: 'missed', callId },
    });
  } catch (err) {
    console.error('Missed call alert failed:', err);
  }
}
