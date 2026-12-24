/**
 * Browser back as the app's back. One spare history entry sits on top of the
 * page; going back pops it, the newest listener that handles it wins (as with
 * React Native's BackHandler) and the entry is put back. When nobody handles
 * it (Home), the browser really goes back.
 */
const listeners = [];
let armed = false;

const arm = () => {
  if (armed) return;
  armed = true;
  window.history.pushState({piBack: true}, '');
};

/** An open alert is cancelled; an open Modal gets its onRequestClose. */
const closeModal = () => {
  if (
    !document.querySelector(
      '[role="alertdialog"], [role="dialog"][aria-modal="true"]',
    )
  ) {
    return false;
  }
  document.dispatchEvent(new KeyboardEvent('keyup', {key: 'Escape'}));
  return true;
};

function onPopState() {
  if (!armed) return;
  armed = false;
  const handled =
    closeModal() ||
    [...listeners].reverse().some(handler => handler() === true);
  if (handled) arm();
  else window.history.back();
}

export function addBackListener(handler) {
  if (!listeners.length) {
    window.addEventListener('popstate', onPopState);
    // Browsers skip entries added before the visitor touched the page.
    window.addEventListener('pointerdown', arm, true);
  }
  listeners.push(handler);
  return {
    remove() {
      const index = listeners.indexOf(handler);
      if (index >= 0) listeners.splice(index, 1);
    },
  };
}
