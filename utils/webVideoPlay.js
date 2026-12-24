/**
 * Start a <video> on the phone website.
 *
 * Mobile browsers refuse to start a clip with sound unless the call comes from
 * a tap, and then the picture never moves. In that case play it muted at once
 * and turn the sound on at the next touch, so it ends up like the app.
 */
const waitingForSound = new Set();
let listening = false;

function playMuted(el) {
  el.muted = true;
  waitingForSound.add(el);
  el.play?.()?.catch?.(() => {});
}

function turnSoundOn() {
  // A swipe is not a "real" tap for the browser: sound would pause the clip.
  if (navigator.userActivation && !navigator.userActivation.isActive) return;
  const clips = [...waitingForSound];
  waitingForSound.clear();
  clips.forEach(el => {
    if (!el.isConnected || el.paused) return;
    el.muted = false;
    if (el.paused) playMuted(el);
    else el.play?.()?.catch?.(() => playMuted(el));
  });
}

function listenForTouch() {
  if (listening || typeof document === 'undefined') return;
  listening = true;
  ['touchend', 'click', 'keydown'].forEach(name =>
    document.addEventListener(name, turnSoundOn, {capture: true, passive: true}),
  );
}

export function playWebVideo(el, {muted = false} = {}) {
  if (!el) return;
  waitingForSound.delete(el);
  el.muted = !!muted;
  const started = el.play?.();
  if (typeof started?.catch !== 'function') return;
  started.catch(error => {
    if (muted || error?.name !== 'NotAllowedError' || !el.isConnected) return;
    listenForTouch();
    playMuted(el);
  });
}

/** The clip was paused or muted on purpose: don't give it sound later. */
export function forgetWebVideoSound(el) {
  waitingForSound.delete(el);
}
