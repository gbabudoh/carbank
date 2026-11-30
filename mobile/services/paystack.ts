import { initPaystack, initFlutterwave, verifyPayment } from './api';
import { PAYSTACK_PUBLIC_KEY, FLW_PUBLIC_KEY } from '../constants/config';
import { AccountTier } from '../types/car';

export type PaymentProvider = 'paystack' | 'flutterwave';

export interface PaymentConfig {
  provider: PaymentProvider;
  reference: string;
  checkoutUrl: string;
  amount: number;
  email: string;
}

export async function startPaystackPayment(plan: AccountTier, listingId?: string): Promise<PaymentConfig> {
  const data = await initPaystack(plan, listingId);
  const params = new URLSearchParams({
    key: PAYSTACK_PUBLIC_KEY,
    email: data.email,
    amount: data.amount.toString(),
    ref: data.reference,
    callback_url: 'carbank://payment-callback',
  });

  return {
    provider: 'paystack',
    reference: data.reference,
    checkoutUrl: `https://checkout.paystack.com/${data.reference}`,
    amount: data.amount / 100,
    email: data.email,
  };
}

export async function startFlutterwavePayment(plan: AccountTier, listingId?: string): Promise<PaymentConfig> {
  const data = await initFlutterwave(plan, listingId);
  const params = new URLSearchParams({
    public_key: FLW_PUBLIC_KEY,
    tx_ref: data.txRef,
    amount: data.amount.toString(),
    currency: 'NGN',
    redirect_url: 'carbank://payment-callback',
    'customer[email]': data.email,
    'customizations[title]': 'CarBank',
    'customizations[description]': `CarBank ${plan} Plan`,
  });

  return {
    provider: 'flutterwave',
    reference: data.txRef,
    checkoutUrl: `https://checkout.flutterwave.com/v3/hosted/pay?${params}`,
    amount: data.amount,
    email: data.email,
  };
}

export async function confirmPayment(reference: string) {
  return verifyPayment(reference);
}
