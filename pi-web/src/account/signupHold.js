/**
 * A business sign-up that waits for the link in the second email. Kept so that
 * reloading the site doesn't get around the waiting screen. Same key as the
 * phone site (pi-front/utils/signupHold.js).
 */
const SIGNUP_HOLD_KEY = 'pi_signup_hold_v1';

export function loadSignupHold() {
  try {
    const hold = JSON.parse(window.localStorage.getItem(SIGNUP_HOLD_KEY));
    return hold?.holdToken ? hold : null;
  } catch {
    return null;
  }
}

export function saveSignupHold(hold) {
  try {
    window.localStorage.setItem(SIGNUP_HOLD_KEY, JSON.stringify(hold));
  } catch {
    // Storage can be unavailable; the screen still holds until the page is closed.
  }
}

export function clearSignupHold() {
  try {
    window.localStorage.removeItem(SIGNUP_HOLD_KEY);
  } catch {
    /* ignore */
  }
}
