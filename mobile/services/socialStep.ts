import type { SocialProvider, SocialResult } from './api';

type Step = Extract<SocialResult, { step: string }> & { provider: SocialProvider; credential: string };

// Held in memory, not in the page address, because the credential signs in
let current: Step | null = null;

export const setSocialStep = (step: Step | null) => {
  current = step;
};

export const getSocialStep = () => current;
