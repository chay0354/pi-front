/**
 * Release builds abort the whole process on a fatal JS error: RN reports it
 * through ExceptionsManager, and on iOS 26 that ends in SIGABRT on the
 * TurboModule queue (react-native issue 54859), and expo-updates' error
 * recovery also crashes when there is no older update to fall back to.
 * This guard hands such errors on as non-fatal, so they are still logged
 * but the app keeps running (screens have their own ErrorBoundary).
 *
 * Must be the first import in index.js.
 */
const ErrorUtilsRef = global.ErrorUtils;
if (ErrorUtilsRef && typeof ErrorUtilsRef.setGlobalHandler === 'function') {
  const previous = ErrorUtilsRef.getGlobalHandler?.();
  ErrorUtilsRef.setGlobalHandler((error, isFatal) => {
    if (isFatal && !__DEV__) {
      try {
        previous?.(error, false);
      } catch (_) {}
      return;
    }
    previous?.(error, isFatal);
  });
}
