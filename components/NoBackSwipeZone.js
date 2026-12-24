import React from 'react';
import {Platform, StyleSheet, View} from 'react-native';
import {requireNativeView, requireOptionalNativeModule} from 'expo';

const NativeZone =
  Platform.OS === 'android' && requireOptionalNativeModule('GestureExclusion')
    ? requireNativeView('GestureExclusion')
    : null;

/**
 * Put inside a slider: on Android a handle resting near the screen's edge is in
 * the system's Back swipe area, so dragging it closed the screen. This covers
 * the slider's row up to both screen edges and takes no touches itself.
 */
export function NoBackSwipeZone() {
  if (!NativeZone) return null;
  return (
    <View pointerEvents="none" collapsable={false} style={styles.zone}>
      <NativeZone style={StyleSheet.absoluteFill} />
    </View>
  );
}

const styles = StyleSheet.create({
  zone: {
    position: 'absolute',
    top: -8,
    bottom: -8,
    left: -40,
    right: -40,
  },
});
