import { initiateCall, joinCall, endCall } from './api';
import { LIVEKIT_URL } from '../constants/config';

export async function startCall(listingId: string) {
  const data = await initiateCall(listingId);
  return {
    roomName: data.roomName,
    token: data.token,
    url: data.livekitUrl || LIVEKIT_URL,
    callId: data.callId,
  };
}

export async function joinRoom(roomName: string) {
  const data = await joinCall(roomName);
  return {
    token: data.token,
    url: data.livekitUrl || LIVEKIT_URL,
    callId: data.callId,
  };
}

export { endCall };
