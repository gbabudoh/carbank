import axios from 'axios';
import { getItem, setItem } from './storage';
import { API_URL } from '../constants/config';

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
  return res.data;
}

export async function login(email: string, password: string) {
  const res = await api.post('/auth/login', { email, password });
  await setItem('token', res.data.token);
  return res.data;
}

export async function getMe() {
  const res = await api.get('/auth/me');
  return res.data.user;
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
  return res.data.listing;
}

export async function searchListings(params: Record<string, string>) {
  const res = await api.get('/listings/search', { params });
  return res.data.listings;
}

export async function getUploadUrl(type: 'exterior' | 'interior') {
  const res = await api.get(`/listings/upload-url/${type}`);
  return res.data as { uploadUrl: string; publicUrl: string; key: string };
}

// ============== CALLS ==============

export async function initiateCall(listingId: string) {
  const res = await api.post('/calls/initiate', { listingId });
  return res.data;
}

export async function joinCall(roomName: string) {
  const res = await api.get(`/calls/join/${roomName}`);
  return res.data;
}

export async function endCall(callId: string) {
  const res = await api.post(`/calls/end/${callId}`);
  return res.data;
}

// ============== MESSAGES ==============

export async function sendMessage(data: {
  listingId: string;
  receiverId: string;
  content: string;
}) {
  const res = await api.post('/messages', data);
  return res.data.message;
}

export async function getInbox() {
  const res = await api.get('/messages/inbox');
  return res.data.messages;
}

export async function markMessageRead(id: string) {
  const res = await api.patch(`/messages/${id}/read`);
  return res.data;
}

// ============== BILLING ==============

export async function getPlans() {
  const res = await api.get('/billing/plans');
  return res.data.plans;
}

export async function initPaystack(plan: string, listingId?: string) {
  const res = await api.post('/billing/paystack/initialize', { plan, listingId });
  return res.data;
}

export async function initFlutterwave(plan: string, listingId?: string) {
  const res = await api.post('/billing/flutterwave/initialize', { plan, listingId });
  return res.data;
}

export async function verifyPayment(reference: string) {
  const res = await api.post('/billing/verify', { reference });
  return res.data;
}

export default api;
