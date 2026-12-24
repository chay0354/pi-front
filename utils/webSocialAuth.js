/**
 * Google and Apple sign-in for the phone website: the same popups the desktop
 * site uses. They hand back an identity token for the app's own login calls.
 */
const GOOGLE_SRC = 'https://accounts.google.com/gsi/client';
const APPLE_SRC =
  'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';
const APPLE_CLIENT_ID =
  process.env.EXPO_PUBLIC_APPLE_WEB_CLIENT_ID || 'com.pi.frontend';

const scripts = {};

function loadScript(src, read) {
  if (read()) return Promise.resolve(read());
  if (!scripts[src]) {
    scripts[src] = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () =>
        read() ? resolve(read()) : reject(new Error('unavailable'));
      script.onerror = () => {
        delete scripts[src];
        reject(new Error('failed to load'));
      };
      document.head.appendChild(script);
    });
  }
  return scripts[src];
}

let googleReady = false;
let onGoogleCredential = null;
let googleToken = null;

/** Draw Google's own button (the only thing that opens its popup) into `host`. */
export async function renderGoogleButton(host, {text, width, height}) {
  const google = await loadScript(GOOGLE_SRC, () =>
    window.google?.accounts?.id ? window.google : null,
  );
  if (!googleReady) {
    google.accounts.id.initialize({
      client_id: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      callback: response => onGoogleCredential?.(response?.credential || null),
      ux_mode: 'popup',
      auto_select: false,
    });
    googleReady = true;
  }
  host.innerHTML = '';
  google.accounts.id.renderButton(host, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    shape: 'pill',
    text,
    width: Math.min(400, Math.round(width)),
    locale: 'he',
  });
  // Google's button is 40px high; stretch the tap area over the app's button.
  host.style.transform = `scaleY(${height / 40})`;
}

export function listenForGoogleCredential(handler) {
  onGoogleCredential = token => {
    if (!token) return;
    googleToken = token;
    handler();
  };
}

export function takeGoogleToken() {
  const token = googleToken;
  googleToken = null;
  if (!token) throw new Error('לא הצלחנו להתחבר עם Google. נסה שוב.');
  return token;
}

/** Safari only opens the popup right after a tap, so have the script ready. */
export function preloadAppleSignIn() {
  return loadScript(APPLE_SRC, () =>
    window.AppleID?.auth ? window.AppleID : null,
  );
}

export async function signInWithAppleOnWeb() {
  const AppleID = await preloadAppleSignIn().catch(() => {
    throw new Error('לא הצלחנו להתחבר עם Apple. נסה שוב.');
  });
  AppleID.auth.init({
    clientId: APPLE_CLIENT_ID,
    scope: 'name email',
    redirectURI: window.location.origin,
    usePopup: true,
  });
  let result;
  try {
    result = await AppleID.auth.signIn();
  } catch (err) {
    const reason = String(err?.error || err?.message || err || '');
    throw new Error(/popup_closed|cancel/i.test(reason) ? 'canceled' : reason);
  }
  const identityToken = String(result?.authorization?.id_token || '').trim();
  if (!identityToken) throw new Error('Apple לא החזיר אסימון התחברות.');
  const person = result?.user?.name;
  return {
    identityToken,
    appleUserId: null,
    email: result?.user?.email || null,
    name: [person?.firstName, person?.lastName].filter(Boolean).join(' ') || null,
  };
}
