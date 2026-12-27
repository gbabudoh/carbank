import type { VideoCall } from '@prisma/client';
import { prisma } from '../config/db';
import { closeRoom } from '../config/livekit';
import { alertMissedCall } from './push';

export const MAX_CALL_SECONDS = 15 * 60;
export const RING_SECONDS = 45;

/**
 * How a call's state is stored:
 * - ringing:  not completed, not ended, started within RING_SECONDS
 * - active:   completed (the seller answered), not ended. `startedAt` is
 *             moved to the moment of answering, so ringing is not counted.
 * - ended:    `endedAt` set, or the time above has run out
 */
export type CallStatus = 'ringing' | 'active' | 'ended';

const ago = (seconds: number) => new Date(Date.now() - seconds * 1000);

export const ringingWhere = () => ({
  completed: false,
  endedAt: null,
  startedAt: { gt: ago(RING_SECONDS) },
});

export const activeWhere = () => ({
  completed: true,
  endedAt: null,
  startedAt: { gt: ago(MAX_CALL_SECONDS) },
});

export function describeCall(call: VideoCall): { status: CallStatus; secondsLeft: number } {
  const limit = call.completed ? MAX_CALL_SECONDS : RING_SECONDS;
  const secondsLeft = Math.ceil(limit - (Date.now() - call.startedAt.getTime()) / 1000);
  if (call.endedAt || secondsLeft <= 0) return { status: 'ended', secondsLeft: 0 };
  return { status: call.completed ? 'active' : 'ringing', secondsLeft };
}

/** `endedBy` is the user who hung up; leave it out when time ran out. */
export async function finishCall(
  call: Pick<VideoCall, 'id' | 'roomName'>,
  endedBy?: string
): Promise<void> {
  const { count } = await prisma.videoCall.updateMany({
    where: { id: call.id, endedAt: null },
    data: { endedAt: new Date() },
  });
  // Not awaited: hanging up should not wait for the alert. Never throws.
  if (count > 0) void alertMissedCall(call.id, endedBy);
  await closeRoom(call.roomName);
}

/** Closes calls that ran out of time, whatever the apps on either end do. */
async function closeOverdueCalls(): Promise<void> {
  const overdue = await prisma.videoCall.findMany({
    where: {
      endedAt: null,
      OR: [
        { completed: true, startedAt: { lte: ago(MAX_CALL_SECONDS) } },
        { completed: false, startedAt: { lte: ago(RING_SECONDS) } },
      ],
    },
    select: { id: true, roomName: true },
    take: 50,
  });
  await Promise.all(overdue.map((call) => finishCall(call)));
}

export function startCallTimekeeper(): void {
  let running = false;
  setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await closeOverdueCalls();
    } catch (err) {
      console.error('Closing overdue calls failed:', err);
    } finally {
      running = false;
    }
  }, 5000);
}
