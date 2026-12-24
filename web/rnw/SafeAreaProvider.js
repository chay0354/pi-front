/**
 * Phone website: the safe-area frame follows the visible page.
 *
 * The library measures the frame once and again only when the insets change, so
 * it kept the old height after the browser's address bar opened or closed. The
 * feed sizes its pages by this frame, and they no longer fitted the screen.
 */
import * as React from 'react';
import {Dimensions, View} from 'react-native';

const SIDES = ['top', 'right', 'bottom', 'left'];

export function NativeSafeAreaProvider({children, style, onInsetsChange}) {
  React.useEffect(() => {
    const probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;left:0;top:0;width:0;height:0;z-index:-1;overflow:hidden;visibility:hidden;' +
      // A short transition reports inset changes through `transitionend`.
      'transition:padding 0.05s;' +
      SIDES.map(side => `padding-${side}:env(safe-area-inset-${side})`).join(';');
    document.body.appendChild(probe);

    const report = () => {
      const computed = window.getComputedStyle(probe);
      const insets = {};
      SIDES.forEach(side => {
        insets[side] =
          parseInt(computed.getPropertyValue(`padding-${side}`), 10) || 0;
      });
      const {width, height} = Dimensions.get('window');
      onInsetsChange({nativeEvent: {insets, frame: {x: 0, y: 0, width, height}}});
    };

    report();
    probe.addEventListener('transitionend', report);
    const subscription = Dimensions.addEventListener('change', report);
    return () => {
      subscription.remove();
      probe.remove();
    };
  }, [onInsetsChange]);

  return <View style={style}>{children}</View>;
}
