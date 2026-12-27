import AsyncStorage from '@react-native-async-storage/async-storage';
import {Platform} from 'react-native';

const ONBOARDING_COMPLETED_KEY = 'pi_onboarding_completed_v1';
// v2: the terms (Pi AI section) also cover sending Pi AI search text to Google Gemini, so
// whoever approved v1 is asked once more. The phone site stays on v1.
const TERMS_ACCEPTED_KEY =
  Platform.OS === 'web' ? 'pi_terms_accepted_v1' : 'pi_terms_accepted_v2';

export async function hasCompletedOnboarding() {
  try {
    const value = await AsyncStorage.getItem(ONBOARDING_COMPLETED_KEY);
    return value === 'true';
  } catch {
    return false;
  }
}

export async function markOnboardingCompleted() {
  await AsyncStorage.setItem(ONBOARDING_COMPLETED_KEY, 'true');
}

export async function hasAcceptedTerms() {
  try {
    const value = await AsyncStorage.getItem(TERMS_ACCEPTED_KEY);
    return value === 'true';
  } catch {
    return false;
  }
}

export async function markTermsAccepted() {
  await AsyncStorage.setItem(TERMS_ACCEPTED_KEY, 'true');
}
