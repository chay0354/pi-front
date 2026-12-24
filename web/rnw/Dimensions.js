/**
 * Phone website: the window keeps its size while the keyboard is open, as in
 * the app. react-native-web measures the visual viewport, so every screen
 * shrank when typing started. The body is 100dvh, which ignores the keyboard.
 */
const listeners = new Set();
let dimensions = null;

function measure() {
  const {body, documentElement} = document;
  const scale = window.devicePixelRatio || 1;
  return {
    window: {
      fontScale: 1,
      scale,
      width: documentElement.clientWidth,
      height: body?.offsetHeight || documentElement.clientHeight,
    },
    screen: {
      fontScale: 1,
      scale,
      width: window.screen.width,
      height: window.screen.height,
    },
  };
}

function onResize() {
  const next = measure();
  const changed =
    !dimensions ||
    next.window.width !== dimensions.window.width ||
    next.window.height !== dimensions.window.height;
  dimensions = next;
  if (changed) [...listeners].forEach(handler => handler(next));
}

window.addEventListener('resize', onResize);
window.visualViewport?.addEventListener('resize', onResize);

export default class Dimensions {
  static get(dimension) {
    if (!dimensions) dimensions = measure();
    return dimensions[dimension];
  }

  static set() {}

  static addEventListener(type, handler) {
    listeners.add(handler);
    return {remove: () => listeners.delete(handler)};
  }

  static removeEventListener(type, handler) {
    listeners.delete(handler);
  }
}
