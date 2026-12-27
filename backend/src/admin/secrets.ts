import crypto from 'crypto';
import bcrypt from 'bcryptjs';

/** Separate keys for separate jobs, all derived from the one server secret. */
export const derivedKey = (purpose: string) =>
  Buffer.from(crypto.hkdfSync('sha256', process.env.JWT_SECRET!, '', `carbank-admin:${purpose}`, 32));

/** Authenticator secrets are stored encrypted, so a database leak alone cannot make codes. */
export function seal(plain: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', derivedKey('totp'), iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64');
}

export function unseal(sealed: string): Buffer {
  const raw = Buffer.from(sealed, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey('totp'), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
}

export const sha256 = (text: string) => crypto.createHash('sha256').update(text).digest('hex');

export const hashPassword = (password: string) => bcrypt.hash(password, 12);

/** What a new or reset staff account starts with. The password is shown once and must be changed. */
export async function freshCredentials() {
  const temporaryPassword = crypto.randomBytes(12).toString('base64url');
  return {
    temporaryPassword,
    data: {
      passwordHash: await hashPassword(temporaryPassword),
      mustChangePassword: true,
      totpSecret: null,
      totpConfirmedAt: null,
      lastTotpStep: null,
      failedCodes: 0,
      lockedUntil: null,
      disabledAt: null,
    },
  };
}
