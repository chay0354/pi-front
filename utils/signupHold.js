import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * A business sign-up that waits for the link in the second email. It is kept so
 * that closing the app doesn't get around the waiting screen. AsyncStorage and
 * not the Keychain: the Keychain survives deleting the app, and would lock the
 * phone to this account for good.
 */
const SIGNUP_HOLD_KEY = 'pi_signup_hold_v1';

export async function loadSignupHold() {
  try {
    const hold = JSON.parse(await AsyncStorage.getItem(SIGNUP_HOLD_KEY));
    return hold?.holdToken ? hold : null;
  } catch {
    return null;
  }
}

export async function saveSignupHold(hold) {
  await AsyncStorage.setItem(SIGNUP_HOLD_KEY, JSON.stringify(hold));
}

export async function clearSignupHold() {
  await AsyncStorage.removeItem(SIGNUP_HOLD_KEY).catch(() => {});
}
