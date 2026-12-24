/** Phone website: KeyboardAvoidingView, which react-native-web leaves empty. */
import React, {useCallback, useEffect, useRef, useState} from 'react';
import View from 'react-native-web/dist/exports/View/index';
import Keyboard from './Keyboard';

const KeyboardAvoidingView = React.forwardRef(
  (
    {
      behavior,
      contentContainerStyle,
      enabled = true,
      keyboardVerticalOffset = 0,
      style,
      children,
      ...rest
    },
    forwardedRef,
  ) => {
    const node = useRef(null);
    const [covered, setCovered] = useState(0);
    const active = enabled && !!behavior;

    const setRef = useCallback(
      next => {
        node.current = next;
        if (typeof forwardedRef === 'function') forwardedRef(next);
        else if (forwardedRef) forwardedRef.current = next;
      },
      [forwardedRef],
    );

    useEffect(() => {
      if (!active) {
        setCovered(0);
        return undefined;
      }
      const measure = frame => {
        if (!node.current || !frame?.height) {
          setCovered(0);
          return;
        }
        // As in React Native: the frame inside its parent, not on the screen.
        const bottom = node.current.offsetTop + node.current.offsetHeight;
        setCovered(
          Math.max(bottom - (frame.screenY - keyboardVerticalOffset), 0),
        );
      };
      measure(Keyboard.metrics());
      const sub = Keyboard.addListener('keyboardWillChangeFrame', event =>
        measure(event.endCoordinates),
      );
      return () => sub.remove();
    }, [active, keyboardVerticalOffset]);

    // Padding for every behavior: on an unmoving page 'height' and 'position'
    // end in the same place, with the content above the keyboard.
    return (
      <View
        {...rest}
        ref={setRef}
        style={active && covered > 0 ? [style, {paddingBottom: covered}] : style}>
        {children}
      </View>
    );
  },
);
KeyboardAvoidingView.displayName = 'KeyboardAvoidingView';

export default KeyboardAvoidingView;
