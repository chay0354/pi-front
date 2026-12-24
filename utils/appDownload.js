/** Where the phone website sends people who want the app. */

/** Redirect in pi-web/vercel.json to the current APK, so a new APK needs no app rebuild. */
export const ANDROID_APP_URL = '/download/android';

/**
 * The iPhone app has no public page yet (TestFlight only). While this is empty,
 * the button on iPhone opens a screen saying the full app is on its way.
 */
export const IPHONE_APP_URL = '';

export function isIphone() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

/** Opened from a Home Screen icon: already full screen, nothing to invite to. */
export function isInstalledToHomeScreen() {
  return (
    navigator.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches
  );
}
