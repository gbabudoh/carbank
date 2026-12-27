import type { User } from '../types/car';

// Browsers get no call alerts: a call only rings while the page is open.
// callAlerts.native.ts is the phone half; keep the exports the same.

export type CallAlertStatus = 'on' | 'off' | 'unsupported';

export function useCallAlerts(_user: User | null, _refreshUser: () => Promise<void>): void {}

export async function getCallAlertStatus(): Promise<CallAlertStatus> {
  return 'unsupported';
}

export async function turnOnCallAlerts(): Promise<CallAlertStatus> {
  return 'unsupported';
}

export async function removeCallAlerts(): Promise<void> {}
