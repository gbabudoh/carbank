import * as Clarity from '@microsoft/react-native-clarity';
import { CLARITY_ID } from '../constants/config';
import type { AnalyticsEvent } from './analytics';

// Phone half: Microsoft Clarity, which records how screens are used.
// Only in real builds, so our own testing with `expo start` is not recorded.
const ON = !!CLARITY_ID && !__DEV__;

/** Never recorded: these show personal details, private messages or payments. */
const PRIVATE = new Set(['Sign in', 'Register', 'Finish sign-up', 'Inbox', 'Conversation', 'Profile', 'Payment', 'Video call']);

let started = false;
let recording = false;
/** Things done on a private screen, reported once recording is on again */
let waiting: string[] = [];

export function trackScreen(name: string, _path: string) {
  if (!ON) return;

  if (PRIVATE.has(name)) {
    if (recording) Clarity.pause().catch(() => {});
    recording = false;
    return;
  }

  if (!started) Clarity.initialize(CLARITY_ID);
  else if (!recording) Clarity.resume().catch(() => {});
  started = true;
  recording = true;

  Clarity.setCurrentScreenName(name).catch(() => {});
  waiting.forEach((event) => Clarity.sendCustomEvent(event).catch(() => {}));
  waiting = [];
}

export function trackEvent(event: AnalyticsEvent, method?: string) {
  if (!ON) return;
  const label = method ? `${event}_${method}` : event;
  if (recording) Clarity.sendCustomEvent(label).catch(() => {});
  else waiting.push(label);
}
