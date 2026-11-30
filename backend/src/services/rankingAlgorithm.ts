export interface CarListingMetrics {
  id: string;
  sellerTier: 'BASIC' | 'PRO';
  createdAt: Date;
  isVinVerified: boolean;
  hasClearAudioInVideos: boolean;
  sellerResponseRate: number;
  videoCallCompletionCount: number;
  messageDropCount: number;
  state: string;
  lga?: string | null;
}

export interface BuyerLocation {
  state: string;
  lga?: string | null;
}

const eq = (a?: string | null, b?: string | null) =>
  !!a && !!b && a.toLowerCase() === b.toLowerCase();

export function calculateListingScore(
  listing: CarListingMetrics,
  buyer: BuyerLocation
): number {
  const hoursSincePosted =
    (Date.now() - listing.createdAt.getTime()) / (1000 * 60 * 60);

  const freshnessScore = Math.max(0, 100 * Math.exp(-0.008 * hoursSincePosted));

  const trustScore =
    (listing.isVinVerified ? 35 : 0) +
    (listing.hasClearAudioInVideos ? 15 : 0) +
    listing.sellerResponseRate * 25;

  const engagementScore =
    listing.videoCallCompletionCount * 10 + listing.messageDropCount * 3;

  const tierBoost = listing.sellerTier === 'PRO' ? 20 : 0;

  // Proximity matters more than the original state-only multiplier
  // implied: a car in the buyer's own LGA is realistically inspectable
  // today, one merely in the same state may be hours away.
  const sameState = eq(listing.state, buyer.state);
  const sameLga = sameState && eq(listing.lga, buyer.lga);
  const locationMultiplier = sameLga ? 1.6 : sameState ? 1.4 : 1.0;

  return (freshnessScore + trustScore + engagementScore + tierBoost) * locationMultiplier;
}
