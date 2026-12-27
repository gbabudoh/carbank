import { Platform } from 'react-native';
import { initPaystack, initFlutterwave, verifyPayment } from './api';
import { AccountTier } from '../types/car';

export type PaymentProvider = 'paystack' | 'flutterwave';

export interface PaymentConfig {
  provider: PaymentProvider;
  reference: string;
  checkoutUrl: string;
  amount: number;
  email: string;
}

function getCallbackUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return `${window.location.origin}/payment`;
  }
  return 'carbank://payment-callback';
}

export async function startPaystackPayment(plan: AccountTier, listingId?: string): Promise<PaymentConfig> {
  const callbackUrl = getCallbackUrl();
  const data = await initPaystack(plan, listingId, callbackUrl);

  return {
    provider: 'paystack',
    reference: data.reference,
    checkoutUrl: data.authorizationUrl,
    amount: data.amount / 100,
    email: data.email,
  };
}

export async function startFlutterwavePayment(plan: AccountTier, listingId?: string): Promise<PaymentConfig> {
  const data = await initFlutterwave(plan, listingId, getCallbackUrl());

  return {
    provider: 'flutterwave',
    reference: data.reference,
    checkoutUrl: data.authorizationUrl,
    amount: data.amount / 100,
    email: data.email,
  };
}

export async function confirmPayment(reference: string) {
  return verifyPayment(reference);
}
