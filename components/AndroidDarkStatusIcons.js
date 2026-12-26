import React from 'react';
import {Platform, StatusBar} from 'react-native';

/** White screens: dark clock and battery on Android, as iPhone already shows. */
export const AndroidDarkStatusIcons = () =>
  Platform.OS === 'android' ? <StatusBar barStyle="dark-content" /> : null;
