import { Platform } from 'react-native';

// Expo inlines EXPO_PUBLIC_* at build time. These are client-side values
// (publishable keys and host names), never secrets — but they are kept
// out of source so the repo carries no infrastructure addresses and so
// test/production can differ without a code change.
// Copy mobile/.env.example to mobile/.env and fill it in.

// Android emulator reaches the host machine on 10.0.2.2; web and iOS
// simulator use localhost.
const LOCAL_HOST = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? `http://${LOCAL_HOST}:3000/api`;

// Falls back to empty: the backend returns the room's URL alongside each
// access token, so this is only a backstop.
export const LIVEKIT_URL = process.env.EXPO_PUBLIC_LIVEKIT_URL ?? '';

export const PAYSTACK_PUBLIC_KEY = process.env.EXPO_PUBLIC_PAYSTACK_PUBLIC_KEY ?? '';
export const FLW_PUBLIC_KEY = process.env.EXPO_PUBLIC_FLW_PUBLIC_KEY ?? '';

// Each of these stays off until it is filled in.
export const CLARITY_ID = process.env.EXPO_PUBLIC_CLARITY_ID ?? '';
export const GA_ID = process.env.EXPO_PUBLIC_GA_ID ?? '';
export const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? '';
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';
