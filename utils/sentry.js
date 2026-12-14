import {Platform} from 'react-native';
import Constants from 'expo-constants';
import * as Sentry from '@sentry/react-native';

/**
 * Crash and error reporting (sentry.io org chay-9q, project pi-app).
 * Native crashes (e.g. a launch crash before JS runs) are caught by the
 * native SDK; JS errors by the JS SDK. Off in dev and on web.
 */
const DSN = String(process.env.EXPO_PUBLIC_SENTRY_DSN || '').trim();
export const sentryEnabled = Boolean(DSN) && !__DEV__ && Platform.OS !== 'web';

if (sentryEnabled) {
  Sentry.init({
    dsn: DSN,
    environment: 'production',
    release: `pi-app@${Constants.expoConfig?.version || 'unknown'}`,
    dist: String(
      Constants.expoConfig?.ios?.buildNumber ||
        Constants.expoConfig?.android?.versionCode ||
        '',
    ),
    enableNativeCrashHandling: true,
    tracesSampleRate: 0.1,
    sendDefaultPii: false,
  });
}

export function captureFatal(error) {
  if (!sentryEnabled) return;
  try {
    Sentry.captureException(error, {level: 'fatal'});
  } catch (_) {}
}

export {Sentry};
