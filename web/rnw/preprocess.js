/**
 * Phone website: lay styles out the way the iOS app does.
 *
 * The app runs with forceRTL + swapLeftAndRightInRTL, so on a phone an authored
 * `left` / `marginLeft` / `textAlign: 'left'` means the START side (physical
 * right in Hebrew). react-native-web keeps them physical, which mirrors half of
 * every screen. Metro swaps react-native-web's own style preprocessor for this
 * one (see metro.config.js), so every screen gets the native meaning.
 */
import rnwPreprocess, {
  createBoxShadowValue,
  createBoxShadowArrayValue,
  createTextShadowValue,
  createTransformValue,
  createTransformOriginValue,
} from 'react-native-web/dist/exports/StyleSheet/preprocess?original';

// Dashed names are real CSS properties that react-native-web passes through
// untouched (its own camelCase ones get re-resolved to left/right).
const OUTER = {
  left: 'inset-inline-start',
  right: 'inset-inline-end',
  insetInlineStart: 'inset-inline-start',
  insetInlineEnd: 'inset-inline-end',
  marginLeft: 'margin-inline-start',
  marginRight: 'margin-inline-end',
  marginInlineStart: 'margin-inline-start',
  marginInlineEnd: 'margin-inline-end',
};
const INNER = {
  paddingLeft: 'padding-inline-start',
  paddingRight: 'padding-inline-end',
  paddingInlineStart: 'padding-inline-start',
  paddingInlineEnd: 'padding-inline-end',
  borderTopLeftRadius: 'border-start-start-radius',
  borderTopRightRadius: 'border-start-end-radius',
  borderBottomLeftRadius: 'border-end-start-radius',
  borderBottomRightRadius: 'border-end-end-radius',
  borderStartStartRadius: 'border-start-start-radius',
  borderStartEndRadius: 'border-start-end-radius',
  borderEndStartRadius: 'border-end-start-radius',
  borderEndEndRadius: 'border-end-end-radius',
};
for (const what of ['Width', 'Color', 'Style']) {
  const css = what.toLowerCase();
  INNER[`borderLeft${what}`] = `border-inline-start-${css}`;
  INNER[`borderRight${what}`] = `border-inline-end-${css}`;
  INNER[`borderInlineStart${what}`] = `border-inline-start-${css}`;
  INNER[`borderInlineEnd${what}`] = `border-inline-end-${css}`;
}

const flip = name =>
  /^border-(start|end)-/.test(name)
    ? name.replace(/-(start|end)-radius$/, (_, s) =>
        s === 'start' ? '-end-radius' : '-start-radius',
      )
    : name.replace(/-(start|end)(?=-|$)/, (_, s) =>
        s === 'start' ? '-end' : '-start',
      );

// Text alignment follows the layout direction, never the writing direction, so
// it goes through variables that only `direction` sets (index.html has the
// right-to-left defaults).
const TEXT_ALIGN = {
  left: 'var(--pi-left)',
  right: 'var(--pi-right)',
  'physical-left': 'left',
  'physical-right': 'right',
};

export function preprocess(style, options) {
  const base = rnwPreprocess(style, options);
  const {direction, writingDirection} = base;
  const out = {};
  const sides = {};

  // Logical CSS sides resolve against the element's own direction. Native puts
  // margins and insets by the parent's (right-to-left unless it says
  // otherwise) and paddings and borders by the element's layout direction.
  const cssDirection =
    writingDirection === 'ltr' || writingDirection === 'rtl'
      ? writingDirection
      : direction;
  const flipOuter = cssDirection === 'ltr';
  const flipInner = cssDirection != null && cssDirection !== (direction || 'rtl');

  for (const prop in base) {
    const value = base[prop];
    if (OUTER[prop]) {
      sides[flipOuter ? flip(OUTER[prop]) : OUTER[prop]] = value;
    } else if (INNER[prop]) {
      sides[flipInner ? flip(INNER[prop]) : INNER[prop]] = value;
    } else if (prop === 'textAlign') {
      out.textAlign = TEXT_ALIGN[value] || value;
    } else if (prop === 'direction' || prop === 'writingDirection') {
      // handled below
    } else {
      out[prop] = value;
    }
  }
  if (cssDirection != null) out.direction = cssDirection;
  if (cssDirection === writingDirection && writingDirection != null) {
    out.unicodeBidi = 'isolate';
  }
  if (direction === 'ltr' || direction === 'rtl') {
    out['--pi-left'] = direction === 'rtl' ? 'right' : 'left';
    out['--pi-right'] = direction === 'rtl' ? 'left' : 'right';
  }
  // On the phone `alignSelf` moves an absolute view sideways only, so it does
  // nothing between two set sides. In CSS it is the vertical axis: Safari shrinks
  // the view to its content, which left the feed's list with no height.
  if (
    base.position === 'absolute' &&
    out.alignSelf != null &&
    sides['inset-inline-start'] != null &&
    sides['inset-inline-end'] != null
  ) {
    delete out.alignSelf;
  }
  // One swipe moves one page, as `pagingEnabled` does on the phone.
  if (out.scrollSnapAlign === 'start') out.scrollSnapStop = 'always';
  // On the phone `flex: 0` means the view's own size. In CSS it starts from zero,
  // which collapsed the feed's side bar and clipped all of it.
  if (out.flex === 0) out.flex = '0 0 auto';
  // On the phone a later `height: undefined` cancels an earlier height (a picture's
  // own size, a base style). react-native-web skips it, so the publish button kept
  // its picture's full height and left an empty strip around it.
  for (const side of ['width', 'height']) {
    if (side in style && style[side] === undefined) out[side] = 'auto';
  }
  // Last, so `marginLeft` beats `margin` whatever the authored order.
  return Object.assign(out, sides);
}

export {
  createBoxShadowValue,
  createBoxShadowArrayValue,
  createTextShadowValue,
  createTransformValue,
  createTransformOriginValue,
};
export default preprocess;
