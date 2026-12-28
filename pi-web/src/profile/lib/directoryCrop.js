/** Shape of the professional card's photo: the same in the app and on the website. */
export const DIRECTORY_CARD_FRAME = {width: 400, height: 248};

/** Framing saved from עריכת תצוגה אופקית on a profile video. */
export function parseDirectoryVideoCrop(value) {
  if (!value) return null;
  let crop = value;
  if (typeof value === 'string') {
    try {
      crop = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!crop || typeof crop !== 'object') return null;
  const aspect = Number(crop.aspect);
  const frameWidth = Number(crop.frameWidth);
  const frameHeight = Number(crop.frameHeight);
  const frameLeft = Number(crop.frameLeft);
  const frameTop = Number(crop.frameTop);
  if (![aspect, frameWidth, frameHeight, frameLeft, frameTop].every(Number.isFinite)) return null;
  if (aspect <= 0 || frameWidth <= 0 || frameHeight <= 0) return null;
  return {aspect, frameWidth, frameHeight, frameLeft, frameTop};
}

/** The app is right-to-left, so its saved `frameLeft` is measured from the right edge. Works both ways. */
export function mirrorCrop(crop) {
  return crop ? {...crop, frameLeft: 1 - crop.frameLeft - crop.frameWidth} : null;
}

/** Position of the video inside the card, from the saved framing. */
export function placedMediaStyle(savedCrop) {
  const crop = mirrorCrop(parseDirectoryVideoCrop(savedCrop));
  if (!crop) return null;
  return {
    position: 'absolute',
    left: `${crop.frameLeft * 100}%`,
    top: `${crop.frameTop * 100}%`,
    width: `${crop.frameWidth * 100}%`,
    height: `${crop.frameHeight * 100}%`,
    objectFit: 'contain',
  };
}
