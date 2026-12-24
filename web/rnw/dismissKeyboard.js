/**
 * Phone website: `keyboardDismissMode="on-drag"` closes the keyboard only when
 * a finger drags the list. react-native-web did it on every scroll, so a chat
 * that scrolls to its last message closed the keyboard the moment it opened.
 */
let dragging = false;

const setDragging = value => () => {
  dragging = value;
};
document.addEventListener('touchmove', setDragging(true), {
  capture: true,
  passive: true,
});
['touchstart', 'touchend', 'touchcancel'].forEach(name =>
  document.addEventListener(name, setDragging(false), {
    capture: true,
    passive: true,
  }),
);

export default function dismissKeyboard() {
  if (dragging) document.activeElement?.blur?.();
}
