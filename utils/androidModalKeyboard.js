import {useCallback, useEffect, useRef, useState} from 'react';
import {Keyboard, Platform} from 'react-native';

const IS_ANDROID = Platform.OS === 'android';
/** The keyboard's height is reported without the navigation bar under it (up to 48). */
const NAV_BAR_MAX = 48;
/** The Back press that hides the keyboard also reaches the window, just after. */
const BACK_AFTER_HIDE_MS = 400;

/**
 * Android windows drawn behind the status bar don't shrink for the keyboard, so
 * it covers their lower part. Put `onLayout` on the full-height view and add
 * `paddingBottom` to it. 0 on iPhone, where KeyboardAvoidingView does this.
 */
export function useAndroidKeyboardPadding() {
  const [keyboard, setKeyboard] = useState(0);
  const [shrunk, setShrunk] = useState(0);
  const fullHeight = useRef(0);

  useEffect(() => {
    if (!IS_ANDROID) return undefined;
    const show = Keyboard.addListener('keyboardDidShow', e =>
      setKeyboard(e?.endCoordinates?.height || 0),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboard(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  /** Where the window does shrink by itself, only the rest is added. */
  const onLayout = useCallback(e => {
    const {height} = e.nativeEvent.layout;
    fullHeight.current = Math.max(fullHeight.current, height);
    setShrunk(fullHeight.current - height);
  }, []);

  const covered = keyboard > 0 ? keyboard + NAV_BAR_MAX - shrunk : 0;
  return {
    onLayout: IS_ANDROID ? onLayout : undefined,
    paddingBottom: covered > NAV_BAR_MAX ? covered : 0,
  };
}

/** For Modal's onRequestClose: Back hides an open keyboard first, then closes. */
export function useBackHidesKeyboardFirst(onClose) {
  const hiddenAt = useRef(0);
  useEffect(() => {
    if (!IS_ANDROID) return undefined;
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      hiddenAt.current = Date.now();
    });
    return () => hide.remove();
  }, []);
  return () => {
    if (IS_ANDROID) {
      if (Keyboard.isVisible()) {
        Keyboard.dismiss();
        return;
      }
      if (Date.now() - hiddenAt.current < BACK_AFTER_HIDE_MS) return;
    }
    onClose?.();
  };
}
