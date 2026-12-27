/**
 * The "pi" account: PI 2701's own promo. Its video always opens Home's featured
 * card, and its ad opens an info screen about the app instead of a project page
 * (no price, floors or construction status to show).
 */
export const PI_ACCOUNT_ID = '31415926-2701-4000-8000-000000000001';

export function isPiPromoListing(listing) {
  if (!listing) return false;
  return (
    String(listing.subscription_id || listing.owner_id || '') === PI_ACCOUNT_ID
  );
}

/** Newest first, as the server sends them. */
export function findPiPromoListing(listings) {
  return (Array.isArray(listings) ? listings : []).find(isPiPromoListing) || null;
}
