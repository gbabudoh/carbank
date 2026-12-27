export type AccountTier = 'BASIC' | 'STARTER' | 'DEALER' | 'SHOWROOM';

export interface Plan {
  tier: AccountTier;
  label: string;
  priceKobo: number;
  priceNaira: number;
  billing: 'per_listing' | 'monthly';
  maxActiveListings: number | null;
  listingDays: number;
  rankBoost: number;
}
export type CarCondition = 'FOREIGN_USED' | 'NIGERIAN_USED' | 'BRAND_NEW';

export interface User {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  state: string;
  lga?: string;
  tier: AccountTier;
  proExpiresAt?: string;
  responseRate?: number;
  avatarUrl?: string | null;
  createdAt?: string;
  activeListings?: number;
  maxActiveListings?: number;
}

export interface CarListing {
  id: string;
  sellerId: string;
  seller: {
    id: string;
    fullName: string;
    tier: AccountTier;
    responseRate: number;
    state: string;
    avatarUrl?: string | null;
  };
  make: string;
  model: string;
  year: number;
  mileageKm: number;
  previousOwners: number;
  condition: CarCondition;
  priceNaira: string;
  state: string;
  lga?: string;
  area?: string;
  exteriorVideoUrl: string;
  interiorVideoUrl: string;
  customDutyPaid: boolean;
  isActive: boolean;
  expiresAt: string;
  createdAt: string;
  score?: number;
}

/** One of the signed-in seller's own cars. */
export type OwnListing = Omit<CarListing, 'seller'> & {
  status: 'live' | 'expired' | 'sold' | 'unpaid' | 'removed';
  interest?: { calls: number; messages: number };
  /** Why CarBank staff removed it. */
  removedReason?: string | null;
};

export interface ChatMessage {
  id: string;
  senderId: string;
  content: string;
  createdAt: string;
}

/** The car a conversation is about. */
export interface ConversationCar {
  id: string;
  sellerId: string;
  make: string;
  model: string;
  year: number;
  priceNaira: string;
  exteriorVideoUrl: string;
  status: 'live' | 'sold' | 'unavailable';
  /** False once staff have removed the car's page */
  canOpen: boolean;
}

interface Person {
  id: string;
  fullName: string;
  avatarUrl: string | null;
}

/** One person and one car, in the inbox. */
export interface Conversation {
  car: ConversationCar;
  person: Person;
  lastMessage: Omit<ChatMessage, 'id'>;
  unread: number;
}

export interface ConversationDetail {
  car: ConversationCar;
  person: Person;
  messages: ChatMessage[];
  hasMore: boolean;
  /** Why no reply is possible, if it is not */
  cannotReply: string | null;
}

export const CONDITION_LABELS: Record<CarCondition, string> = {
  FOREIGN_USED: 'Tokunbo',
  NIGERIAN_USED: 'Nigerian Used',
  BRAND_NEW: 'Brand New',
};

/** Some sellers type the make again in the model, as in "Toyota Toyota Yaris". */
export function carTitle({ year, make, model }: Pick<CarListing, 'year' | 'make' | 'model'>) {
  const repeated = model.toLowerCase().startsWith(`${make.toLowerCase()} `);
  return `${year} ${repeated ? '' : `${make} `}${model}`;
}
