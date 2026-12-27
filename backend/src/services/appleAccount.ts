import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { SocialSignIn } from './googleAccount';

const KEYS_URL = 'https://appleid.apple.com/auth/keys';
/** The iPhone app this proof must have been made for */
const APP_ID = process.env.APPLE_BUNDLE_ID || 'com.carbank.app';

type AppleKey = crypto.JsonWebKey & { kid: string };

let keys: AppleKey[] = [];
let fetchedAt = 0;

/** Apple changes its keys now and then, so an unknown one is looked up again. */
async function appleKey(kid: string) {
  const age = Date.now() - fetchedAt;
  const known = keys.some((k) => k.kid === kid);
  // A made-up key must not make us ask Apple on every request
  if (age > 24 * 60 * 60 * 1000 || (!known && age > 60 * 1000)) {
    const res = await fetch(KEYS_URL, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Apple keys: ${res.status}`);
    keys = ((await res.json()) as { keys: AppleKey[] }).keys;
    fetchedAt = Date.now();
  }
  const key = keys.find((k) => k.kid === kid);
  return key && crypto.createPublicKey({ key, format: 'jwk' });
}

export const appleSignIn: SocialSignIn = {
  name: 'Apple',
  idField: 'appleId',
  isOn: () => true,
  read: async (credential) => {
    const kid = jwt.decode(credential, { complete: true })?.header.kid;
    if (!kid) return null;
    // Not caught: if Apple cannot be reached, that is our error, not a false proof
    const key = await appleKey(kid);
    if (!key) return null;
    try {
      const who = jwt.verify(credential, key, {
        algorithms: ['RS256'],
        issuer: 'https://appleid.apple.com',
        audience: APP_ID,
      }) as jwt.JwtPayload;
      if (!who.sub) return null;
      // Apple sends this as true or "true". The name only ever reaches the phone.
      const verified = String(who.email_verified) === 'true';
      return { id: who.sub, email: verified && who.email ? who.email : null, name: '' };
    } catch {
      return null;
    }
  },
};
