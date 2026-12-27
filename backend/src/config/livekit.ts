import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';

const apiKey = process.env.LIVEKIT_API_KEY!;
const apiSecret = process.env.LIVEKIT_API_SECRET!;

export const livekitUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL!;

const rooms = new RoomServiceClient(livekitUrl.replace(/^ws/, 'http'), apiKey, apiSecret);

export async function createLiveKitToken(
  roomName: string,
  participantIdentity: string,
  participantName: string,
  ttlSeconds: number
): Promise<string> {
  const token = new AccessToken(apiKey, apiSecret, {
    identity: participantIdentity,
    name: participantName,
    ttl: ttlSeconds,
  });

  token.addGrant({
    room: roomName,
    roomJoin: true,
    canPublish: true,
    canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE],
    canSubscribe: true,
  });

  return token.toJwt();
}

/** Disconnects everyone. A room that is already gone counts as closed. */
export async function closeRoom(roomName: string): Promise<void> {
  try {
    await rooms.deleteRoom(roomName);
  } catch (err: any) {
    if (err?.status !== 404 && err?.code !== 'not_found') {
      console.warn(`Could not close call room ${roomName}:`, err?.message);
    }
  }
}

export async function participantCount(roomName: string): Promise<number> {
  try {
    return (await rooms.listParticipants(roomName)).length;
  } catch (err: any) {
    if (err?.status === 404 || err?.code === 'not_found') return 0;
    throw err;
  }
}
