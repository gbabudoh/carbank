import axios from 'axios';
import { getItem, setItem } from './storage';
import { trackEvent } from './analytics';
import { API_URL } from '../constants/config';
import { CarListing, ChatMessage, Conversation, ConversationDetail, OwnListing, User } from '../types/car';

const api = axios.create({ baseURL: API_URL, timeout: 15000 });

api.interceptors.request.use(async (config) => {
  const token = await getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ============== AUTH ==============

export async function register(data: {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  state: string;
  lga?: string;
}) {
  const res = await api.post('/auth/register', data);
  await setItem('token', res.data.token);
  trackEvent('sign_up', 'email');
  return res.data;
}

export async function login(email: string, password: string) {
  const res = await api.post('/auth/login', { email, password });
  await setItem('token', res.data.token);
  trackEvent('login', 'email');
  return res.data;
}

export type SocialProvider = 'google' | 'apple';

export type SocialResult =
  | { step?: undefined; token: string; user: User }
  /** This email already has an account: its password links the two */
  | { step: 'password'; email: string }
  /** New to CarBank */
  | { step: 'details'; email: string; name: string };

export async function signInWith(
  provider: SocialProvider,
  credential: string,
  more: {
    password?: string;
    details?: { fullName: string; phone: string; state: string; lga: string };
  } = {},
): Promise<SocialResult> {
  const res = await api.post(`/auth/${provider}`, { credential, ...more });
  const result = res.data as SocialResult;
  if (!result.step) {
    await setItem('token', result.token);
    trackEvent(more.details ? 'sign_up' : 'login', provider);
  }
  return result;
}

export async function getMe() {
  const res = await api.get('/auth/me');
  return res.data.user;
}

export type AvatarFit = 'cover' | 'contain';

export async function saveAvatar(picture: Blob, fit: AvatarFit) {
  const res = await api.post('/auth/me/avatar', picture, {
    params: { fit },
    headers: { 'Content-Type': picture.type || 'image/jpeg' },
    timeout: 60000,
    // Otherwise axios turns a phone's file into text
    transformRequest: (data) => data,
  });
  return res.data.avatarUrl as string;
}

export async function removeAvatar() {
  await api.delete('/auth/me/avatar');
  return null;
}

// ============== LISTINGS ==============

export async function getFeed(state?: string, page = 1, lga?: string) {
  // Omitted params let the server fall back to the signed-in user's own
  // location, which is what drives the proximity multiplier.
  const res = await api.get('/listings/feed', { params: { state, lga, page } });
  return res.data;
}

export async function getListing(id: string) {
  const res = await api.get(`/listings/${id}`);
  return res.data.listing;
}

export async function createListing(data: any) {
  const res = await api.post('/listings', data);
  trackEvent('list_car');
  return res.data as { listing: CarListing; requiresPayment: boolean };
}

export async function getMyListings(page: number) {
  const res = await api.get('/listings/mine', { params: { page } });
  return res.data as { listings: OwnListing[]; total: number; hasMore: boolean };
}

export async function markSold(id: string) {
  await api.post(`/listings/${id}/sold`);
}

export async function relist(id: string) {
  const res = await api.post(`/listings/${id}/relist`);
  return res.data as { requiresPayment: boolean };
}

export async function getDealerCatalogue(dealerId: string, page: number) {
  const res = await api.get(`/listings/dealer/${dealerId}`, { params: { page } });
  return res.data as {
    dealer: CarListing['seller'] & { lga?: string };
    listings: CarListing[];
    total: number;
    hasMore: boolean;
  };
}

export type SearchSort = 'newest' | 'cheapest' | 'dearest' | 'mileage';

export async function searchListings(params: {
  q?: string;
  state?: string;
  lga?: string;
  condition?: string;
  minPrice?: number;
  maxPrice?: number;
  minYear?: number;
  dutyPaid?: 'true';
  sort: SearchSort;
  page: number;
}) {
  const res = await api.get('/listings/search', { params });
  return res.data as { listings: CarListing[]; total: number; hasMore: boolean };
}

export async function getUploadUrl(type: 'exterior' | 'interior') {
  const res = await api.get(`/listings/upload-url/${type}`);
  return res.data as { uploadUrl: string; publicUrl: string; key: string };
}

// ============== CALLS ==============

export interface CallSession {
  callId: string;
  token: string;
  livekitUrl: string;
  otherName: string;
  status: 'ringing' | 'active' | 'ended';
  secondsLeft: number;
}

export interface IncomingCallInfo {
  id: string;
  callerName: string;
  listing: { id: string; year: number; make: string; model: string };
}

export async function initiateCall(listingId: string): Promise<CallSession> {
  const res = await api.post('/calls/initiate', { listingId });
  trackEvent('start_video_call');
  return res.data;
}

export async function answerCall(callId: string): Promise<CallSession> {
  const res = await api.post(`/calls/answer/${callId}`);
  return res.data;
}

export async function getIncomingCall(): Promise<IncomingCallInfo | null> {
  const res = await api.get('/calls/incoming');
  return res.data.call;
}

export async function getCallStatus(
  callId: string
): Promise<Pick<CallSession, 'status' | 'secondsLeft'> & { answered: boolean }> {
  const res = await api.get(`/calls/status/${callId}`);
  return res.data;
}

export async function endCall(callId: string) {
  const res = await api.post(`/calls/end/${callId}`);
  return res.data;
}

export async function registerPushDevice(token: string) {
  await api.post('/calls/device', { token });
}

export async function removePushDevice(token: string) {
  await api.post('/calls/device/remove', { token });
}

// ============== MESSAGES ==============

export async function sendMessage(data: {
  listingId: string;
  receiverId: string;
  content: string;
}) {
  const res = await api.post('/messages', data);
  trackEvent('send_message');
  return res.data.message as ChatMessage;
}

export async function getConversations(): Promise<Conversation[]> {
  const res = await api.get('/messages/conversations');
  return res.data.conversations;
}

/** The latest messages, or the ones before `before`. Marks them read. */
export async function getConversation(
  listingId: string, userId: string, before?: string,
): Promise<ConversationDetail> {
  const res = await api.get(`/messages/conversations/${listingId}/${userId}`, { params: { before } });
  return res.data;
}

export async function getUnread(): Promise<number> {
  const res = await api.get('/messages/unread');
  return res.data.conversations;
}

// ============== BILLING ==============

export async function getPlans() {
  const res = await api.get('/billing/plans');
  return res.data.plans;
}

export async function initPaystack(plan: string, listingId?: string, callbackUrl?: string) {
  const res = await api.post('/billing/paystack/initialize', { plan, listingId, callbackUrl });
  return res.data;
}

export async function initFlutterwave(plan: string, listingId?: string, callbackUrl?: string) {
  const res = await api.post('/billing/flutterwave/initialize', { plan, listingId, callbackUrl });
  return res.data;
}

export async function verifyPayment(reference: string) {
  const res = await api.post('/billing/verify', { reference });
  return res.data;
}

export default api;
