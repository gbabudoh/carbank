export type Tier = 'BASIC' | 'STARTER' | 'DEALER' | 'SHOWROOM';

export interface TierConfig {
  label: string;
  /** Kobo. BASIC is charged per listing; the rest are monthly. */
  priceKobo: number;
  billing: 'per_listing' | 'monthly';
  /** null = unlimited. */
  maxActiveListings: number | null;
  /** How long a paid listing stays live. */
  listingDays: number;
  /** Flat bonus added to the feed ranking score. */
  rankBoost: number;
}

/**
 * Single source of truth for what each tier costs and buys.
 *
 * Pricing rationale: a dealer nets ₦300k–₦1.5M per sale, so ₦10,000/mo
 * is ~3% of a single sale. The per-listing fee is deliberately high
 * enough to act as a spam filter — cheap listings are what let ghost
 * listings and middlemen flood a marketplace.
 */
export const TIERS: Record<Tier, TierConfig> = {
  BASIC: {
    label: 'Basic',
    priceKobo: 200_000, // ₦2,000 per listing
    billing: 'per_listing',
    maxActiveListings: 5,
    listingDays: 14,
    rankBoost: 0,
  },
  STARTER: {
    label: 'Starter',
    priceKobo: 1_000_000, // ₦10,000/mo
    billing: 'monthly',
    maxActiveListings: 15,
    listingDays: 30,
    rankBoost: 15,
  },
  DEALER: {
    label: 'Dealer',
    priceKobo: 3_000_000, // ₦30,000/mo
    billing: 'monthly',
    maxActiveListings: 50,
    listingDays: 30,
    rankBoost: 25,
  },
  SHOWROOM: {
    label: 'Showroom',
    priceKobo: 7_500_000, // ₦75,000/mo
    billing: 'monthly',
    maxActiveListings: null,
    listingDays: 30,
    rankBoost: 35,
  },
};

export const PAID_TIERS: Tier[] = ['STARTER', 'DEALER', 'SHOWROOM'];

export function isTier(v: unknown): v is Tier {
  return typeof v === 'string' && v in TIERS;
}

/**
 * Resolves what a user is actually entitled to right now.
 *
 * Anything that grants a paid benefit must go through this rather than
 * reading `user.tier`, because a stored paid tier means nothing once the
 * subscription has lapsed. Legacy `PRO` rows map to DEALER.
 */
export function effectiveTier(user: {
  tier: string;
  proExpiresAt?: Date | null;
}): Tier {
  if (user.tier === 'BASIC') return 'BASIC';
  if (!user.proExpiresAt || user.proExpiresAt.getTime() <= Date.now()) return 'BASIC';
  if (user.tier === 'PRO') return 'DEALER';
  return isTier(user.tier) ? user.tier : 'BASIC';
}

export function limitsFor(tier: Tier): TierConfig {
  return TIERS[tier];
}

export function atListingLimit(tier: Tier, activeCount: number): boolean {
  const max = TIERS[tier].maxActiveListings;
  return max !== null && activeCount >= max;
}

export const naira = (kobo: number) => kobo / 100;
