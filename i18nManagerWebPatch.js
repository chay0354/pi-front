/**
 * Fills gaps in react-native-web before any screen loads. No-op on native.
 *
 * react-native-web's I18nManager is a stub that always answers "not RTL".
 * The phone website lays styles out like the native app (web/rnw), so it must
 * also answer like it.
 */
import {BackHandler, I18nManager, Platform} from 'react-native';
import {addBackListener} from './web/backButton';

if (Platform.OS === 'web') {
  I18nManager.isRTL = true;
  I18nManager.swapLeftAndRightInRTL = () => {};
  I18nManager.getConstants = () => ({
    isRTL: true,
    doLeftAndRightSwapInRTL: true,
  });
  // `ios` styles are what a phone browser should fall back to.
  const select = Platform.select;
  Platform.select = spec =>
    'web' in spec || !('ios' in spec) ? select(spec) : spec.ios;
  // The browser's back button (or edge swipe) works like Android's in the app.
  BackHandler.addEventListener = (_event, handler) => addBackListener(handler);
}
