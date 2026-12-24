/**
 * Phone website: React Native's keyboard events, read from the visual viewport
 * (browsers shrink it when the on-screen keyboard opens).
 */
import RNWKeyboard from 'react-native-web/dist/exports/Keyboard/index?original';

/** Smaller changes are browser bars sliding, not a keyboard. */
const MIN_KEYBOARD = 120;
const DURATION = 250;

const listeners = {};
let height = 0;

const emit = (name, frame) => {
  const event = {
    duration: DURATION,
    easing: 'keyboard',
    isEventFromThisApp: true,
    startCoordinates: frame,
    endCoordinates: frame,
  };
  [...(listeners[name] || [])].forEach(handler => handler(event));
};

const isTyping = () => {
  const node = document.activeElement;
  return (
    !!node &&
    (node.tagName === 'INPUT' ||
      node.tagName === 'TEXTAREA' ||
      node.isContentEditable)
  );
};

/** Part of the page, from its bottom, that the keyboard covers. */
function coveredHeight() {
  const viewport = window.visualViewport;
  if (!viewport || viewport.scale > 1.01 || !isTyping()) return 0;
  if (document.body.offsetHeight - viewport.height < MIN_KEYBOARD) return 0;
  return Math.max(
    0,
    Math.round(
      document.body.getBoundingClientRect().bottom -
        viewport.offsetTop -
        viewport.height,
    ),
  );
}

function sync() {
  const next = coveredHeight();
  if (next === height) return;
  const wasOpen = height > 0;
  height = next;
  const frame = {
    height: next,
    screenX: 0,
    screenY: document.body.offsetHeight - next,
    width: document.body.offsetWidth,
  };
  emit('keyboardWillChangeFrame', frame);
  if (next > 0) {
    emit('keyboardWillShow', frame);
    emit('keyboardDidShow', frame);
  } else if (wasOpen) {
    emit('keyboardWillHide', frame);
    emit('keyboardDidHide', frame);
  }
  emit('keyboardDidChangeFrame', frame);
}

/**
 * iOS Safari pushes the whole page up to show the field, so the header leaves
 * the screen. The app lifts only what is above the keyboard: put the page back,
 * let the screens react, and if the field is still covered scroll it into view.
 */
let settleTimer = null;
function settle() {
  clearTimeout(settleTimer);
  settleTimer = setTimeout(() => {
    const viewport = window.visualViewport;
    if (!viewport || !isTyping() || viewport.scale > 1.01) return;
    if (document.body.offsetHeight - viewport.height < MIN_KEYBOARD) return;
    if (window.scrollY > 0) window.scrollTo(0, 0);
    sync();
    settleTimer = setTimeout(() => {
      if (!isTyping()) return;
      const rect = document.activeElement.getBoundingClientRect();
      const bottom = viewport.offsetTop + viewport.height;
      if (rect.top >= bottom - 24 || rect.bottom <= viewport.offsetTop) {
        document.activeElement.scrollIntoView({block: 'center'});
      }
    }, DURATION + 100);
  }, 60);
}

if (window.visualViewport) {
  const onChange = () => {
    sync();
    settle();
  };
  window.visualViewport.addEventListener('resize', onChange);
  window.visualViewport.addEventListener('scroll', sync);
  document.addEventListener('focusin', settle);
  document.addEventListener('focusout', () => setTimeout(sync, 50));
}

const Keyboard = {
  ...RNWKeyboard,
  isVisible: () => height > 0,
  metrics: () =>
    height > 0
      ? {
          height,
          screenX: 0,
          screenY: document.body.offsetHeight - height,
          width: document.body.offsetWidth,
        }
      : undefined,
  addListener(name, handler) {
    if (!listeners[name]) listeners[name] = new Set();
    listeners[name].add(handler);
    return {remove: () => listeners[name].delete(handler)};
  },
  removeAllListeners(name) {
    listeners[name]?.clear();
  },
  dismiss: () => document.activeElement?.blur?.(),
  scheduleLayoutAnimation() {},
};

export default Keyboard;
