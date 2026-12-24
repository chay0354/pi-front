import {Dimensions, Platform} from 'react-native';

/** Home's height without the project card and the story rings (iPhone layout). */
const FIXED_HEIGHT = 440;
/** The card's side margins in the app. */
const CARD_MARGINS = 40;
/** Short phones leave the card little height; keep it at least this tall. */
const MIN_CARD_HEIGHT = 140;
/** Below this the rest of Home gets too small, so the card shrinks along. */
const MIN_SCALE = 0.7;
const MAX_SCALE = 1.15;

/** Status bar and home indicator of the iPhone with this screen, in points. */
function iphoneInsets(width, height) {
  if (height / width < 2) return {top: 20, bottom: 0};
  if (height >= 874 && width >= 402 && width !== 414 && width !== 428 && width !== 430) {
    return {top: 62, bottom: 34};
  }
  if (height === 812 || height === 844 || height === 896 || height === 926) {
    return {top: 47, bottom: 34};
  }
  return {top: 59, bottom: 34};
}

/** Height of the project card in the iPhone app on a screen of this size. */
function appCardHeight(width) {
  const screen = Dimensions.get('screen');
  const height = Math.min(
    Math.max(screen.width, screen.height),
    width * 2.25,
  );
  const insets = iphoneInsets(width, height);
  return Math.max(
    MIN_CARD_HEIGHT,
    height - insets.top - insets.bottom / 2 - FIXED_HEIGHT - width / 4,
  );
}

const APP_LAYOUT = {scale: 1, cardScale: 1, cardMargin: null};

/**
 * Browser bars leave Home less height than the app has. The project card keeps
 * the size it has in the iPhone app on the same screen, and everything around
 * it is drawn smaller, so all of Home is always visible.
 *
 * `scale`: Home's canvas, which gets wider as it shrinks (the rings are a
 * quarter of its width). `cardScale`: the card against its size in the app.
 * `cardMargin`: the card's side margin inside the canvas; null = app layout.
 */
export function homeFit(width, height) {
  if (Platform.OS !== 'web' || !(width > 0) || !(height > 0)) return APP_LAYOUT;
  // A phone on its side: Home scrolls instead (see `webSideways` in Home).
  if (width > height) return APP_LAYOUT;
  const card = appCardHeight(width);
  const free = height - width / 4;
  let cardScale = 1;
  let scale = Math.min(MAX_SCALE, (free - card) / FIXED_HEIGHT);
  if (scale < MIN_SCALE) {
    cardScale = free / (card + FIXED_HEIGHT * MIN_SCALE);
    scale = MIN_SCALE * cardScale;
  }
  if (Math.abs(scale - 1) < 0.01) return APP_LAYOUT;
  const cardWidth = (width - CARD_MARGINS) * cardScale;
  return {scale, cardScale, cardMargin: (width - cardWidth) / 2 / scale};
}
