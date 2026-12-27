import {createContext, useContext} from 'react';
import {Platform} from 'react-native';

/**
 * Android adds extra space above and below every text that has no lineHeight
 * (includeFontPadding), so rows and fields came out taller than on iPhone.
 * Text and TextInput get iPhone metrics by default (accessibilityRuntime.js).
 *
 * Home keeps the Android geometry it always had: its subtree is wrapped with
 * `value={true}`, and screens opened from it reset to `false`.
 */
export const AndroidFontPaddingContext = createContext(false);

/** Rubik's line height as a share of its font size: what iPhone gives a line. */
const RUBIK_LINE = 1.185;
const NO_FONT_PADDING = {includeFontPadding: false};

/** Default text style, placed before the component's own style. */
export function useAndroidTextDefaults() {
  const keepsFontPadding = useContext(AndroidFontPaddingContext);
  return Platform.OS === 'android' && !keepsFontPadding
    ? NO_FONT_PADDING
    : null;
}

function firstNumber(...values) {
  return values.find(value => typeof value === 'number');
}

/**
 * Default TextInput style. Android also brings the system field's own padding,
 * and measures an auto-height field with the system font, not with Rubik.
 */
export function androidInputDefaults(textDefaults, flat, multiline) {
  if (!textDefaults) return null;
  const base = {...textDefaults, padding: 0};
  if (multiline || flat.height != null || typeof flat.fontSize !== 'number') {
    return base;
  }
  const top =
    firstNumber(flat.paddingTop, flat.paddingVertical, flat.padding) || 0;
  const bottom =
    firstNumber(flat.paddingBottom, flat.paddingVertical, flat.padding) || 0;
  const borders =
    (firstNumber(flat.borderTopWidth, flat.borderWidth) || 0) +
    (firstNumber(flat.borderBottomWidth, flat.borderWidth) || 0);
  const line = firstNumber(flat.lineHeight) || Math.ceil(flat.fontSize * RUBIK_LINE);
  return {...base, height: line + top + bottom + borders};
}

const FIRST_LETTER = /[A-Za-z\u00C0-\u024F\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF]/;
const RTL_LETTER = /[\u0590-\u05FF\u0600-\u06FF]/;
const RIGHT_TO_LEFT_MARK = '\u200F';
const LEFT_TO_RIGHT_MARK = '\u200E';

/**
 * iPhone honors `writingDirection`; Android ignores it and goes by the first
 * letter, so an English address in a Hebrew row was laid out the other way.
 * Text with digits and signs only ("1 / 3", "+972 50", "100 - 200") reads left
 * to right on iPhone and turned into "3 / 1" on Android.
 * Returns the text with a direction mark that gives it iPhone's direction, or
 * null to leave it as is.
 */
export function androidDirectedText(textDefaults, writingDirection, children) {
  if (!textDefaults || children == null) return null;
  const parts = Array.isArray(children) ? children : [children];
  if (!parts.every(p => typeof p === 'string' || typeof p === 'number')) {
    return null;
  }
  const text = parts.join('');
  const letter = text.match(FIRST_LETTER)?.[0];
  if (letter) {
    const isRtl = RTL_LETTER.test(letter);
    if (writingDirection === 'rtl' && !isRtl) return RIGHT_TO_LEFT_MARK + text;
    if (writingDirection === 'ltr' && isRtl) return LEFT_TO_RIGHT_MARK + text;
    return null;
  }
  if (writingDirection === 'rtl') return null;
  if (!/^[\d\s.,:/()+\-–₪%*]+$/.test(text)) return null;
  if (!/^\s*[+\-–(*]\s*\d|\d.*[\s/()\-–*].*\d/.test(text)) return null;
  return LEFT_TO_RIGHT_MARK + text;
}
