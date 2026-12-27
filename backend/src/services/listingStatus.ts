/**
 * There is no "sold" column, so a sold car is stored as inactive with this
 * expiry. Unpaid cars are inactive too, but always carry a real date.
 */
export const SOLD = new Date(0);

/** The cars buyers may see. Every public list must use this. */
export const onSale = () => ({
  isActive: true,
  expiresAt: { gt: new Date() },
  removedAt: null,
  seller: { suspendedAt: null },
});
