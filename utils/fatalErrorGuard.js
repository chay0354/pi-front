/**
 * Release builds abort the whole process on a fatal JS error: RN reports it
 * through ExceptionsManager, and on iOS 26 that ends in SIGABRT on the
 * TurboModule queue (react-native issue 54859), and expo-updates' error
 * recovery also crashes when there is no older update to fall back to.
 * This guard reports such errors to Sentry and logs them, but the app keeps
 * running (screens have their own ErrorBoundary).
 *
 * Imported right after utils/sentry in index.js, so fatal errors are still
 * sent to Sentry before being downgraded.
 */
import {captureFatal} from './sentry';

const ErrorUtilsRef = global.ErrorUtils;
if (ErrorUtilsRef && typeof ErrorUtilsRef.setGlobalHandler === 'function') {
  const previous = ErrorUtilsRef.getGlobalHandler?.();
  ErrorUtilsRef.setGlobalHandler((error, isFatal) => {
    if (isFatal && !__DEV__) {
      // Report once to Sentry as fatal, log it, and keep the app running.
      // (The previous handler would abort, or report it a second time.)
      captureFatal(error);
      // eslint-disable-next-line no-console
      console.error('[fatalErrorGuard]', error);
      return;
    }
    previous?.(error, isFatal);
  });
}
