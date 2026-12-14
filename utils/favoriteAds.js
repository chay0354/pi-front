/**
 * Favorites (מועדפים) as the server sees them: the same list the Favorites screen
 * shows, so the heart badge in the feed always matches it.
 */
import {getListings} from './api';

/** Detect feed-post rows so we can exclude them from the favorites list. */
export const isFavoritesFeedPost = item => {
  if (!item) return false;
  const type = String(
    item.property_type || item.propertyType || item.propertyTypeRaw || '',
  ).toLowerCase();
  if (type.includes('post')) return true;
  if (
    item.feed_post === true ||
    item.feed_post === 'true' ||
    item.feed_post === 't'
  )
    return true;
  const description = String(item.description || '').trim();
  if (description.toLowerCase() === 'post' || description === 'פוסט') {
    return true;
  }
  const urls = [
    item.main_image_url,
    item.image_url,
    item.image,
    ...(Array.isArray(item.images)
      ? item.images.map(i =>
          i && typeof i === 'object' ? i.uri || i.image_url : i,
        )
      : []),
    ...(Array.isArray(item.listing_images)
      ? item.listing_images.map(i =>
          i && typeof i === 'object' ? i.image_url || i.uri : i,
        )
      : []),
  ].filter(Boolean);
  return urls.some(u => /post_\d/i.test(String(u)));
};

/** Optional feed category (1, 2, …) → number, or null for all categories. */
export function favoritesCategoryParam(categoryId) {
  if (categoryId == null || String(categoryId).trim() === '') return null;
  const c = parseInt(String(categoryId), 10);
  return !Number.isNaN(c) && c > 0 ? c : null;
}

/**
 * Ids of the ads in this user's favorites (posts excluded), optionally in one
 * category. Returns null when the server can't be reached.
 */
export async function fetchFavoriteAdIds(userId, categoryId = null) {
  if (userId == null || String(userId).trim() === '') return new Set();
  const query = {
    status: 'published',
    user_id: String(userId).trim(),
    favorites_only: true,
  };
  const c = favoritesCategoryParam(categoryId);
  if (c != null) query.category = c;
  try {
    const res = await getListings(query);
    if (!res?.success || !Array.isArray(res.listings)) return null;
    return new Set(
      res.listings
        .filter(l => l?.id != null && !isFavoritesFeedPost(l))
        .map(l => String(l.id)),
    );
  } catch {
    return null;
  }
}
