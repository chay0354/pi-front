import {useSyncExternalStore} from 'react';

/**
 * Start a <video> on the phone website, with sound as in the app.
 *
 * Phone browsers give sound only to a <video> element that was once started or
 * loaded inside a tap. Swiping to the next clip is not a tap, so a new element
 * per clip stayed silent. The clips therefore share a small set of elements
 * (see components/WebVideo.js), and the first tap anywhere on the site, usually
 * on Home, allows sound for all of them.
 *
 * If a clip still may not start with sound, it plays muted at once and gets its
 * sound at the next tap.
 */
const POOL_SIZE = 8;
const idle = [];
const inUse = new Set();
const allowed = new WeakSet();
const waitingForSound = new Set();
const blockedListeners = new Set();
let soundTapAt = 0;

const soundBlockedChanged = () => blockedListeners.forEach(listener => listener());

/** True while a clip that should have sound plays muted until the next tap. */
export function useWebSoundBlocked() {
  return useSyncExternalStore(
    listener => {
      blockedListeners.add(listener);
      return () => blockedListeners.delete(listener);
    },
    () => waitingForSound.size > 0,
    () => false,
  );
}

const hasDom = typeof document !== 'undefined' && !!document.createElement;

function stopWaiting(el) {
  if (waitingForSound.delete(el)) soundBlockedChanged();
}

function playMuted(el) {
  el.muted = true;
  waitingForSound.add(el);
  soundBlockedChanged();
  el.play?.()?.catch?.(() => {});
}

function isRealTap() {
  // A swipe is not a "real" tap for the browser: sound would pause the clip.
  return !navigator.userActivation || navigator.userActivation.isActive;
}

function onTouch() {
  if (!isRealTap()) return;
  const clips = [...waitingForSound];
  waitingForSound.clear();
  clips.forEach(el => {
    if (!el.isConnected || el.paused) return;
    el.muted = false;
    allowed.add(el);
    if (el.paused) playMuted(el);
    else {
      soundTapAt = Date.now();
      el.play?.()?.catch?.(() => playMuted(el));
    }
  });
  if (clips.length) soundBlockedChanged();
  while (idle.length + inUse.size < POOL_SIZE) idle.push(newVideo());
  [...idle, ...inUse].forEach(el => {
    // load() starts a clip over, so leave one that already runs.
    if (allowed.has(el) || !el.paused || el.currentTime > 0) return;
    allowed.add(el);
    el.load();
  });
}

function newVideo() {
  const el = document.createElement('video');
  el.playsInline = true;
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');
  return el;
}

if (hasDom) {
  ['touchend', 'click', 'keydown'].forEach(name =>
    document.addEventListener(name, onTouch, {capture: true, passive: true}),
  );
}

/** An element for one clip; prefers one that may already play with sound. */
export function takeWebVideo() {
  const ready = idle.findIndex(el => allowed.has(el));
  const el = idle.splice(Math.max(ready, 0), 1)[0] || newVideo();
  inUse.add(el);
  return el;
}

/** The clip left the screen: empty the element and keep it for the next one. */
export function returnWebVideo(el) {
  stopWaiting(el);
  inUse.delete(el);
  el.pause();
  el.removeAttribute('src');
  el.removeAttribute('poster');
  el.removeAttribute('style');
  el.load();
  el.remove();
  if (idle.length < POOL_SIZE) idle.push(el);
}

export function playWebVideo(el, {muted = false} = {}) {
  if (!el) return;
  stopWaiting(el);
  el.muted = !!muted;
  const started = el.play?.();
  if (typeof started?.catch !== 'function') return;
  started.catch(error => {
    if (muted || error?.name !== 'NotAllowedError' || !el.isConnected) return;
    playMuted(el);
  });
}

/** The clip was paused or muted on purpose: don't give it sound later. */
export function forgetWebVideoSound(el) {
  stopWaiting(el);
}

/** True once, right after a tap that only turned the sound on. */
export function wasSoundTap() {
  const was = Date.now() - soundTapAt < 500;
  soundTapAt = 0;
  return was;
}
