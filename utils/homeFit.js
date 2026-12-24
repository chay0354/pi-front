import {Dimensions, Platform} from 'react-native';

/** Home's height without the project card and the story rings (iPhone layout). */
const FIXED_HEIGHT = 440;
/** The card's side margins in the app. */
const CARD_MARGINS = 40;
/** The shortest screens would leave the card almost nothing. */
const MIN_CARD_HEIGHT = 112;
/** Height of the header logo in the app. */
const LOGO_HEIGHT = 134;
/** Empty space on Home that can close up without anything looking different. */
const SPARE_GAPS = 61;
/** Smallest sizes against the app: hardly noticeable, then for short windows. */
const SUBTLE = {ring: 0.88, logo: 0.85, card: 1};
const SHORT = {ring: 0.82, logo: 0.75, card: 0.9};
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

const APP_LAYOUT = {
  scale: 1,
  cardScale: 1,
  cardMargin: null,
  logoScale: 1,
  ringScale: 1,
  gaps: 0,
};

const mix = (from, to, t) => from + (to - from) * t;

/**
 * Browser bars leave Home less height than the app has, and all of Home must
 * stay visible. The category squares and the project card keep the size they
 * have in the iPhone app on the same screen. The missing height comes from the
 * empty gaps, then the story rings and the logo; only a very short window also
 * makes the card smaller (same proportions), and in the end all of Home.
 *
 * `scale`: Home's canvas, which gets wider as it shrinks. `cardScale`,
 * `logoScale`, `ringScale`: against the size in the app. `cardMargin`: the
 * card's side margin inside the canvas; null = app layout. `gaps`: how far the
 * spare gaps are closed, 0 to 1.
 */
export function homeFit(width, height) {
  if (Platform.OS !== 'web' || !(width > 0) || !(height > 0)) return APP_LAYOUT;
  // A phone on its side: Home scrolls instead (see `webSideways` in Home).
  if (width > height) return APP_LAYOUT;
  const card = appCardHeight(width);
  const ring = (width - 70) / 4;
  const layout = ({scale = 1, card: cardScale, ring: ringScale, logo, gaps}) => ({
    scale,
    cardScale,
    cardMargin: (width - (width - CARD_MARGINS) * cardScale) / 2 / scale,
    logoScale: logo,
    ringScale,
    gaps,
  });
  const saving = (from, to) =>
    (from.ring - to.ring) * ring +
    (from.logo - to.logo) * LOGO_HEIGHT +
    (from.card - to.card) * card;
  const between = (from, to, t) => ({
    ring: mix(from.ring, to.ring, t),
    logo: mix(from.logo, to.logo, t),
    card: mix(from.card, to.card, t),
  });
  const full = {ring: 1, logo: 1, card: 1};

  let missing = FIXED_HEIGHT + width / 4 + card - height;
  if (missing < 0) {
    // More height than the app has: a little bigger, so the card keeps its shape.
    const scale = Math.min(MAX_SCALE, (height - width / 4 - card) / FIXED_HEIGHT);
    return scale < 1.01 ? APP_LAYOUT : layout({...full, scale, gaps: 0});
  }
  if (missing < 1) return APP_LAYOUT;
  if (missing <= SPARE_GAPS) return layout({...full, gaps: missing / SPARE_GAPS});
  missing -= SPARE_GAPS;
  for (const [from, to] of [[full, SUBTLE], [SUBTLE, SHORT]]) {
    const most = saving(from, to);
    if (missing <= most) return layout({...between(from, to, missing / most), gaps: 1});
    missing -= most;
  }
  const rings = ring * SHORT.ring;
  const scale = (height - rings) / (height + missing - rings);
  return layout({...SHORT, card: SHORT.card * scale, scale, gaps: 1});
}
