/**
 * Prefer Mux HLS for playback; fall back to the raw uploaded MP4 when no HLS
 * is available (e.g. Mux over quota / processing not run) so video posts still
 * play instead of collapsing to a text card.
 */

import {Platform} from 'react-native';

/**
 * `resolveAdVideoUri` / `resolveStorySlideUri` (single URL, used by expo-av
 * players and "has video" checks): in the app they return the raw uploaded
 * file when there is one. expo-av on iOS 26 froze / zoomed / went black on
 * Mux HLS. The feed, ad screen and story viewer play through expo-video
 * instead and use `resolveAdVideoPlayback` / `resolveStorySlidePlayback`,
 * which return Mux HLS first with the raw file as fallback.
 * Web keeps HLS (hls.js works there).
 */
const PREFER_FILE_PLAYBACK = Platform.OS !== 'web';

/** Raw file URL -> Mux playback id, so posters still come from Mux. */
const muxIdByFileUri = new Map();

function rememberMuxIdForFile(fileUri, hlsUri) {
  const id = muxPlaybackIdFromUri(hlsUri);
  if (fileUri && id) muxIdByFileUri.set(String(fileUri).trim(), id);
}

export function isHlsUri(uri) {
  const s = uri != null ? String(uri).trim().toLowerCase() : '';
  return s.includes('.m3u8') || s.includes('stream.mux.com');
}

/** Extract Mux playback id from stream.mux.com/{id}.m3u8 (or similar). */
export function muxPlaybackIdFromUri(uri) {
  const s = uri != null ? String(uri).trim() : '';
  if (!s) return '';
  const m = s.match(/stream\.mux\.com\/([A-Za-z0-9]+)/i);
  return m?.[1] ? String(m[1]) : '';
}

/**
 * Stable Mux poster thumbnail for feed preload (avoids black first frame).
 * Pass `width` to get a phone-sized JPEG instead of the full video frame —
 * a ~40KB download instead of hundreds of KB, so posters paint instantly.
 */
export function muxThumbnailUri(uri, opts = {}) {
  const id =
    muxPlaybackIdFromUri(uri) ||
    (uri != null ? muxIdByFileUri.get(String(uri).trim()) || '' : '');
  if (!id) return '';
  const params = [];
  const time = Number(opts.time);
  if (Number.isFinite(time) && time >= 0) params.push(`time=${time}`);
  const width = Number(opts.width);
  if (Number.isFinite(width) && width > 0) {
    params.push(`width=${Math.round(width)}`);
  }
  const q = params.length > 0 ? `?${params.join('&')}` : '';
  return `https://image.mux.com/${id}/thumbnail.jpg${q}`;
}

/**
 * Cap Mux HLS rendition. Low-end Android decoders choke on 1080p+ HLS, and a
 * lower ceiling also means less data to fetch+decode for the very first
 * segment — directly speeds up "time to first frame" on every device, not
 * just A07. 540p is still sharp on a phone screen at feed size.
 */
export function cappedMuxUri(uri, maxResolution = '540p') {
  const s = uri != null ? String(uri).trim() : '';
  if (!s || !/stream\.mux\.com/i.test(s)) return s;
  if (/[?&]max_resolution=/i.test(s)) return s;
  return `${s}${s.includes('?') ? '&' : '?'}max_resolution=${maxResolution}`;
}

const VIDEO_FILE_REGEX = /\.(mp4|mov|m4v|webm|ogg|ogv|mkv)(\?|#|$)/i;

function isDirectVideoFileUri(uri) {
  const s = uri != null ? String(uri).trim() : '';
  if (!s) return false;
  if (isHlsUri(s)) return false;
  return VIDEO_FILE_REGEX.test(s);
}

/** Raw uploaded video file (Supabase MP4) usable directly by expo-av. */
function directVideoFromListing(listing) {
  if (!listing) return null;
  const src = listing.video_url != null ? String(listing.video_url).trim() : '';
  if (isDirectVideoFileUri(src)) return src;
  const videos = listing.listing_videos;
  if (Array.isArray(videos)) {
    for (const v of videos) {
      const s =
        v?.source_video_url != null ? String(v.source_video_url).trim() : '';
      if (isDirectVideoFileUri(s)) return s;
    }
  }
  const main =
    listing.main_image_url != null ? String(listing.main_image_url).trim() : '';
  if (isDirectVideoFileUri(main)) return main;
  return null;
}

function hlsFromListing(listing) {
  if (!listing) return null;
  const hls =
    listing.video_hls_url != null ? String(listing.video_hls_url).trim() : '';
  if (hls && listing.video_status !== 'failed') return hls;
  const videos = listing.listing_videos;
  if (Array.isArray(videos)) {
    for (const v of videos) {
      const vHls =
        v?.video_hls_url != null ? String(v.video_hls_url).trim() : '';
      if (vHls && v.video_status !== 'failed') return vHls;
    }
  }
  const playback =
    listing.video_playback_url != null
      ? String(listing.video_playback_url).trim()
      : '';
  if (playback && isHlsUri(playback)) return playback;
  return null;
}

/**
 * Poster for a listing row's video. Rows carry the raw file in `video_url`, which
 * has no Mux id of its own, so the id comes from the row's HLS address.
 */
export function listingVideoPosterUri(listing, opts = {}) {
  return muxThumbnailUri(hlsFromListing(listing), opts);
}

/** Raw MP4 (or direct file) for edit forms — not HLS playback URL. */
export function resolveListingEditVideoSourceUrl(listing) {
  if (!listing) return null;
  const videos = listing.listing_videos;
  if (Array.isArray(videos)) {
    for (const v of videos) {
      const src =
        v?.source_video_url != null ? String(v.source_video_url).trim() : '';
      if (isDirectVideoFileUri(src)) return src;
      const raw = v?.video_url != null ? String(v.video_url).trim() : '';
      if (isDirectVideoFileUri(raw)) return raw;
    }
  }
  const direct =
    listing.video_url != null ? String(listing.video_url).trim() : '';
  if (isDirectVideoFileUri(direct)) return direct;
  if (direct && !isHlsUri(direct)) return direct;
  return null;
}

/** Mux HLS when ready, else the raw uploaded MP4 so the post still plays. */
export function resolveAdVideoUri(listing) {
  const hls = hlsFromListing(listing);
  const file = directVideoFromListing(listing);
  if (PREFER_FILE_PLAYBACK && file) {
    if (hls) rememberMuxIdForFile(file, hls);
    return file;
  }
  return hls || file;
}

function hlsFromStorySlide(slide) {
  if (!slide) return null;
  // An image story can carry a Mux URL by mistake (the server once sent
  // .jpg uploads to Mux); showing that as an image is a black screen.
  if (String(slide.media_type || '').toLowerCase() === 'image') return null;
  const hls =
    slide.media_hls_url != null ? String(slide.media_hls_url).trim() : '';
  if (hls && slide.video_status !== 'failed') return hls;
  const playback =
    slide.media_playback_url != null
      ? String(slide.media_playback_url).trim()
      : '';
  if (playback && isHlsUri(playback)) return playback;
  return null;
}

function directVideoFromStorySlide(slide) {
  if (!slide) return null;
  const src = slide.media_url != null ? String(slide.media_url).trim() : '';
  if (isDirectVideoFileUri(src)) return src;
  const source =
    slide.source_video_url != null ? String(slide.source_video_url).trim() : '';
  if (isDirectVideoFileUri(source)) return source;
  return null;
}

export function resolveStorySlideUri(slide) {
  if (!slide) return null;
  const hls = hlsFromStorySlide(slide);
  const file = directVideoFromStorySlide(slide);
  if (PREFER_FILE_PLAYBACK && file) {
    if (hls) rememberMuxIdForFile(file, hls);
    return file;
  }
  const videoUri = hls || file;
  if (videoUri) return videoUri;
  // Images and other non-video story slides use the original media_url directly.
  const mediaUrl =
    slide.media_url != null ? String(slide.media_url).trim() : '';
  return mediaUrl || null;
}

/**
 * Raw uploaded story file to fall back to when the main (Mux HLS) source
 * errors or stalls on the device. Null when the main source is already that file.
 */
export function resolveStorySlideFallbackUri(slide) {
  if (!slide || slide.media_type !== 'video') return null;
  const main = resolveStorySlideUri(slide);
  const direct = directVideoFromStorySlide(slide);
  if (!direct || direct === main) return null;
  return direct;
}

/**
 * expo-video playback (feed, ad screen, stories): Mux HLS capped to 720p when
 * ready, with the raw uploaded file as fallback if HLS errors or stalls.
 * Returns {uri, fallbackUri}; uri is null when there is no video.
 */
export function resolveAdVideoPlayback(listing, maxResolution = '720p') {
  const hls = hlsFromListing(listing);
  const file = directVideoFromListing(listing);
  if (hls && file) rememberMuxIdForFile(file, hls);
  const uri = hls ? cappedMuxUri(hls, maxResolution) : file;
  return {uri: uri || null, fallbackUri: hls && file ? file : null};
}

/** Same as resolveAdVideoPlayback, for a video story slide. */
export function resolveStorySlidePlayback(slide) {
  if (!slide || slide.media_type !== 'video') {
    return {uri: resolveStorySlideUri(slide), fallbackUri: null};
  }
  const hls = hlsFromStorySlide(slide);
  const file = directVideoFromStorySlide(slide);
  if (hls && file) rememberMuxIdForFile(file, hls);
  const uri = hls ? cappedMuxUri(hls, '720p') : file;
  return {
    uri: uri || resolveStorySlideUri(slide),
    fallbackUri: hls && file ? file : null,
  };
}

export function isVideoProcessing(item) {
  return String(item?.video_status || '').toLowerCase() === 'processing';
}

export function listingHasMuxVideo(listing) {
  return Boolean(resolveAdVideoUri(listing));
}
