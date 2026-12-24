import {Platform} from 'react-native';

/** Home's height without the project card and the story rings (iPhone layout). */
const FIXED_HEIGHT = 441;
/** The project card keeps at least this height, like a landscape video. */
const MIN_CARD_HEIGHT = 200;

/**
 * Browser bars leave Home less height than the app has. The whole screen is
 * then drawn a little smaller, so all of it is always visible. 1 = full size.
 * The canvas gets wider as it shrinks, and the rings are a quarter of its width.
 */
export function homeFitScale(width, height) {
  if (Platform.OS !== 'web' || !(width > 0) || !(height > 0)) return 1;
  // A phone on its side: Home scrolls instead (see `webSideways` in Home).
  if (width > height) return 1;
  return Math.min(
    1,
    (height - width / 4) / (FIXED_HEIGHT + MIN_CARD_HEIGHT),
  );
}
