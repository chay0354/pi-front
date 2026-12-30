/**
 * Elevate Vision's promo ("Three Towers", Hebrew subtitles): plays at the top of
 * the Elevate Vision screen. The "Three Towers" project uses the same stream.
 */
/** On Mux, up to 1080p: starts from a small segment instead of the whole file. */
export const ELEVATE_PROMO_HLS_URL =
  'https://stream.mux.com/EHcRs9fQVvaD4DgswQGbsY02KaMa00NZZl6rf3VqNCEYw.m3u8';
/** The same video as a 720p file, for browsers and when the stream fails. */
export const ELEVATE_PROMO_VIDEO_URL =
  'https://opxeruasowoaybceskyp.supabase.co/storage/v1/object/public/user-pohto-video/listings/videos/1798657512046-three-towers-720.mp4';
export const ELEVATE_PROMO_FALLBACK_URL = ELEVATE_PROMO_VIDEO_URL;
/** On the pi-front `media-assets` branch; the commit is pinned so the CDN copy never goes stale. */
export const ELEVATE_PROMO_POSTER_URL =
  'https://cdn.jsdelivr.net/gh/chay0354/pi-front@45ff6ea6f1f69174600faa2bbc3698651b3e7c61/elevatevision/three-towers-poster-hd.jpg';
