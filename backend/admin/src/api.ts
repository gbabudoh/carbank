import { useCallback, useEffect, useState } from 'react';

export type Role = 'OWNER' | 'MANAGER' | 'SUPPORT' | 'FINANCE';
export type Permission =
  | 'cars.view' | 'cars.moderate' | 'cars.vin' | 'cars.export'
  | 'users.view' | 'users.suspend' | 'users.export'
  | 'money.view' | 'log.view' | 'staff.manage';

export interface Me {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  permissions: Permission[];
}

export interface Page<T> {
  rows: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type CarStatus = 'live' | 'hidden' | 'removed' | 'unpaid' | 'sold' | 'expired';

export interface CarRow {
  id: string;
  name: string;
  priceNaira: string;
  state: string;
  createdAt: string;
  status: CarStatus;
  checked: boolean;
  video: string;
  seller: { id: string; fullName: string };
}

export interface PaymentRow {
  id: string;
  reference: string;
  provider: string;
  plan: string;
  naira: number;
  paid: boolean;
  createdAt: string;
  user: { id: string; fullName: string };
}

/** Sent when the session ends, so the app can return to the sign-in page. */
export const SIGNED_OUT = 'carbank-signed-out';

export async function api<T = { ok: true }>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/admin${path}`, body === undefined ? {} : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CarBank-Admin': '1' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach the server. Check your connection.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data as T;
  if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event(SIGNED_OUT));
  throw new Error(data.error ?? 'Something went wrong. Please try again.');
}

/** Saves a list as a file. Errors are shown on the page instead of being saved. */
export async function download(path: string) {
  const res = await fetch(`/api/admin${path}`).catch(() => null);
  if (!res?.ok) {
    if (res?.status === 401) window.dispatchEvent(new Event(SIGNED_OUT));
    throw new Error('Could not download the file. Please try again.');
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await res.blob());
  link.download = /filename="(.+?)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'carbank.csv';
  link.click();
  URL.revokeObjectURL(link.href);
}

/** Loads a page's data, and again whenever the path changes or `reload` is called. */
export function useApi<T>(path: string) {
  const [state, setState] = useState<{ path: string; data?: T; error?: string }>({ path });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    api<T>(path)
      .then((data) => { if (current) setState({ path, data }); })
      .catch((err: Error) => { if (current) setState({ path, error: err.message }); });
    return () => { current = false; };
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return { data: state.data, error: state.error, loading: state.path !== path || (!state.data && !state.error), reload };
}

const TIME_ZONE = 'Africa/Lagos';
export const naira = (value: string | number) => `₦${Number(value).toLocaleString('en-NG')}`;
export const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: TIME_ZONE });
export const dayTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE,
  });
