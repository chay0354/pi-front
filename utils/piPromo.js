import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The "pi" account: PI 2701's own promo. Its video opens Home's featured
 * card once, the first time a person enters the app, and its ad opens an info screen about the app instead of a project page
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

const PI_PROMO_SEEN_KEY = 'piPromoSeen';

export async function hasSeenPiPromo() {
  try {
    return (await AsyncStorage.getItem(PI_PROMO_SEEN_KEY)) === '1';
  } catch (_) {
    return false;
  }
}

export async function markPiPromoSeen() {
  try {
    await AsyncStorage.setItem(PI_PROMO_SEEN_KEY, '1');
  } catch (_) {}
}
