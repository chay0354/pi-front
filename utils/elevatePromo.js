/**
 * Elevate Vision's promo ("Three Towers", Hebrew subtitles): plays in Home's ad
 * window and at the top of the Elevate Vision screen. Kept on the pi-front
 * `media-assets` branch; the commit is pinned so the CDN copy never goes stale.
 */
const FILES = 'chay0354/pi-front';
const COMMIT = '69f055f6ae92e8c14a554ce501832966b9437372';
const cdn = file => `https://cdn.jsdelivr.net/gh/${FILES}@${COMMIT}/elevatevision/${file}`;

export const ELEVATE_PROMO_VIDEO_URL = cdn('three-towers-540.mp4');
export const ELEVATE_PROMO_FALLBACK_URL = `https://raw.githubusercontent.com/${FILES}/${COMMIT}/elevatevision/three-towers-540.mp4`;
export const ELEVATE_PROMO_POSTER_URL = cdn('three-towers-540.jpg');

/** Stands in for a listing in Home's ad window. */
export const ELEVATE_HOME_AD = {
  id: 'elevate-vision',
  media: {
    type: 'video',
    uri: ELEVATE_PROMO_VIDEO_URL,
    fallbackUri: ELEVATE_PROMO_FALLBACK_URL,
    posterUri: ELEVATE_PROMO_POSTER_URL,
  },
};

export function isElevateHomeAd(listing) {
  return listing?.id === ELEVATE_HOME_AD.id;
}
