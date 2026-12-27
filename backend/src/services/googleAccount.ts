import { OAuth2Client } from 'google-auth-library';

export interface SocialAccount {
  /** Google's or Apple's own id for them; never changes, unlike their email */
  id: string;
  email: string | null;
  name: string;
}

export interface SocialSignIn {
  name: string;
  idField: 'googleId' | 'appleId';
  isOn: () => boolean;
  /** Who this is, or null if the proof is false, too old, or made for another app. */
  read: (credential: string) => Promise<SocialAccount | null>;
}

const google = new OAuth2Client();

/** iPhones have a client ID of their own. */
const clientIds = () =>
  [process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_IOS_CLIENT_ID].filter((id): id is string => !!id);

export const googleSignIn: SocialSignIn = {
  name: 'Google',
  idField: 'googleId',
  isOn: () => clientIds().length > 0,
  read: async (credential) => {
    try {
      const ticket = await google.verifyIdToken({ idToken: credential, audience: clientIds() });
      const who = ticket.getPayload();
      if (!who?.sub || !who.email || who.email_verified !== true) return null;
      return { id: who.sub, email: who.email, name: who.name ?? '' };
    } catch {
      return null;
    }
  },
};
