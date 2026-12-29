/**
 * Elevate Vision's promo ("Three Towers", Hebrew subtitles): plays at the top of
 * the Elevate Vision screen. The "Three Towers" project uses it too. Kept on the pi-front
 * `media-assets` branch; the commit is pinned so the CDN copy never goes stale.
 */
const FILES = 'chay0354/pi-front';
const COMMIT = '69f055f6ae92e8c14a554ce501832966b9437372';
const cdn = file => `https://cdn.jsdelivr.net/gh/${FILES}@${COMMIT}/elevatevision/${file}`;

export const ELEVATE_PROMO_VIDEO_URL = cdn('three-towers-540.mp4');
/** The same video on Mux: starts from a small segment instead of the whole file. */
export const ELEVATE_PROMO_HLS_URL =
  'https://stream.mux.com/k01xeUHgdLnJ23zK02NP9LYh4PU6jLEHd3xGjkROkyEzM.m3u8';
export const ELEVATE_PROMO_FALLBACK_URL = `https://raw.githubusercontent.com/${FILES}/${COMMIT}/elevatevision/three-towers-540.mp4`;
export const ELEVATE_PROMO_POSTER_URL = cdn('three-towers-540.jpg');
