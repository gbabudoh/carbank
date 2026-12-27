import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DisconnectReason, LocalVideoTrack, RemoteTrack, Room, RoomEvent, Track, VideoTrack,
} from 'livekit-client';
import { answerCall, endCall, getCallStatus, initiateCall } from './api';
import { LIVEKIT_URL } from '../constants/config';
import { playRemoteAudio, prepareCallMedia, releaseCallMedia } from './callMedia';

export type CallPhase = 'connecting' | 'ringing' | 'live' | 'ended';

/** How long to wait for the other person to come back after a dropped connection. */
const REJOIN_SECONDS = 30;

const errorText = (err: any, fallback: string) => err?.response?.data?.error ?? fallback;

/**
 * Runs one video call from start to finish.
 *
 * Buyers pass only the listing; sellers also pass the call they are answering.
 * Leaving the screen by any route ends the call for both people.
 */
export function useCall(listingId: string, answerCallId?: string) {
  const isSeller = Boolean(answerCallId);
  const [phase, setPhase] = useState<CallPhase>('connecting');
  const [otherName, setOtherName] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState('');
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [remoteVideo, setRemoteVideo] = useState<VideoTrack | null>(null);
  const [localVideo, setLocalVideo] = useState<VideoTrack | null>(null);
  const [otherOnline, setOtherOnline] = useState(false);
  const [micOn, setMicOn] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  // Sellers start on the back camera, since they are there to show the car
  const [facing, setFacing] = useState<'user' | 'environment'>(isSeller ? 'environment' : 'user');

  const roomRef = useRef<Room | null>(null);
  const finishRef = useRef<(text: string, failure?: boolean) => void>(() => {});

  useEffect(() => {
    let done = false;
    let callId: string | undefined;
    let live = false;
    let name = 'The other person';
    let room: Room | null = null;
    let statusTimer: ReturnType<typeof setInterval> | undefined;
    let rejoinTimer: ReturnType<typeof setTimeout> | undefined;
    const stopAudio = new Map<RemoteTrack, () => void>();

    const cleanUp = () => {
      done = true;
      clearInterval(statusTimer);
      clearTimeout(rejoinTimer);
      stopAudio.forEach((stop) => stop());
      stopAudio.clear();
      room?.disconnect();
      roomRef.current = null;
      releaseCallMedia();
      if (callId) endCall(callId).catch(() => {});
    };

    const finish = (text: string, failure = false) => {
      if (done) return;
      cleanUp();
      setMessage(text);
      setFailed(failure);
      setRemoteVideo(null);
      setLocalVideo(null);
      setPhase('ended');
    };
    finishRef.current = finish;

    const goLive = (secondsLeft: number) => {
      live = true;
      setEndsAt(Date.now() + secondsLeft * 1000);
      setPhase('live');
      // Answered, so checking often no longer matters
      clearInterval(statusTimer);
      statusTimer = setInterval(checkStatus, 10_000);
    };

    /** The server decides when a call is answered or over. */
    const checkStatus = async () => {
      if (!callId || done) return;
      try {
        const s = await getCallStatus(callId);
        if (done) return;
        if (s.status === 'active' && !live) goLive(s.secondsLeft);
        if (s.status === 'ended') {
          finish(s.answered ? 'Call ended' : `${name} didn't answer`);
        }
      } catch {
        // A missed check is harmless; the next one catches up
      }
    };

    const run = async () => {
      const blocked = await prepareCallMedia();
      if (done) return releaseCallMedia();
      if (blocked) return finish(blocked, true);

      let data;
      try {
        data = answerCallId ? await answerCall(answerCallId) : await initiateCall(listingId);
      } catch (err) {
        return finish(errorText(err, 'Could not start the call. Check your connection.'), true);
      }
      callId = data.callId;
      // Left while connecting: the server has opened a call, so close it
      if (done) {
        endCall(data.callId).catch(() => {});
        return;
      }
      name = data.otherName;
      setOtherName(name);

      room = new Room({ adaptiveStream: false, dynacast: true });
      roomRef.current = room;
      const r = room;

      const syncLocal = () => {
        const pub = r.localParticipant.getTrackPublication(Track.Source.Camera);
        setLocalVideo(pub && !pub.isMuted ? pub.videoTrack ?? null : null);
        setCameraOn(r.localParticipant.isCameraEnabled);
        setMicOn(r.localParticipant.isMicrophoneEnabled);
      };
      const syncRemote = () => {
        const other = [...r.remoteParticipants.values()][0];
        const pub = other?.getTrackPublication(Track.Source.Camera);
        setOtherOnline(Boolean(other));
        setRemoteVideo(pub && !pub.isMuted ? pub.videoTrack ?? null : null);
      };

      r.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) stopAudio.set(track, playRemoteAudio(track));
        syncRemote();
      })
        .on(RoomEvent.TrackUnsubscribed, (track) => {
          stopAudio.get(track)?.();
          stopAudio.delete(track);
          syncRemote();
        })
        .on(RoomEvent.TrackMuted, () => { syncRemote(); syncLocal(); })
        .on(RoomEvent.TrackUnmuted, () => { syncRemote(); syncLocal(); })
        .on(RoomEvent.LocalTrackPublished, syncLocal)
        .on(RoomEvent.LocalTrackUnpublished, syncLocal)
        .on(RoomEvent.ParticipantConnected, () => {
          clearTimeout(rejoinTimer);
          syncRemote();
          checkStatus();
        })
        .on(RoomEvent.ParticipantDisconnected, () => {
          syncRemote();
          clearTimeout(rejoinTimer);
          rejoinTimer = setTimeout(
            () => finish(`${name} lost connection`),
            REJOIN_SECONDS * 1000
          );
        })
        .on(RoomEvent.Disconnected, (reason) => {
          if (done) return;
          if (reason === DisconnectReason.ROOM_DELETED) {
            finish(live ? 'Call ended' : `${name} didn't answer`);
          } else {
            finish('The connection was lost', true);
          }
        });

      try {
        await r.connect(data.livekitUrl || LIVEKIT_URL, data.token);
      } catch {
        return finish('Could not reach the call server. Please try again.', true);
      }
      if (done) return;
      syncRemote();

      if (data.status === 'active') {
        goLive(data.secondsLeft);
      } else if (!live) {
        setPhase('ringing');
        statusTimer = setInterval(checkStatus, 2_000);
      }

      // Asked for separately: refusing one should not cost the other
      const refused: string[] = [];
      await r.localParticipant.setMicrophoneEnabled(true).catch(() => refused.push('microphone'));
      if (done) return;
      await r.localParticipant
        .setCameraEnabled(true, { facingMode: isSeller ? 'environment' : 'user' })
        .catch(() => refused.push('camera'));
      if (done) return;
      syncLocal();
      if (refused.length) {
        setNotice(`CarBank can't use your ${refused.join(' or ')}. Allow access in your settings.`);
      }
    };

    run();

    return () => {
      if (!done) cleanUp();
    };
  }, [listingId, answerCallId, isSeller]);

  const toggleMic = useCallback(async () => {
    const p = roomRef.current?.localParticipant;
    if (!p) return;
    try {
      await p.setMicrophoneEnabled(!p.isMicrophoneEnabled);
      setNotice('');
    } catch {
      setNotice("CarBank can't use your microphone. Allow access in your settings.");
    }
    setMicOn(p.isMicrophoneEnabled);
  }, []);

  const toggleCamera = useCallback(async () => {
    const p = roomRef.current?.localParticipant;
    if (!p) return;
    try {
      await p.setCameraEnabled(!p.isCameraEnabled, { facingMode: facing });
      setNotice('');
    } catch {
      setNotice("CarBank can't use your camera. Allow access in your settings.");
    }
    setCameraOn(p.isCameraEnabled);
  }, [facing]);

  const flipCamera = useCallback(async () => {
    const pub = roomRef.current?.localParticipant.getTrackPublication(Track.Source.Camera);
    const next = facing === 'user' ? 'environment' : 'user';
    if (!(pub?.track instanceof LocalVideoTrack)) return;
    try {
      await pub.track.restartTrack({ facingMode: next });
      setFacing(next);
    } catch {
      setNotice('Could not switch camera.');
    }
  }, [facing]);

  const timeUp = useCallback(() => finishRef.current('The 15-minute call limit was reached'), []);

  return {
    phase, otherName, message, failed, notice, endsAt, remoteVideo, localVideo, otherOnline,
    micOn, cameraOn, facing, isSeller, toggleMic, toggleCamera, flipCamera, timeUp,
  };
}
