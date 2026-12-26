import React from 'react';
import {StyleSheet, Text, View} from 'react-native';

let AppModule = null;
try {
  // Loaded here, not with a static import, so an error while the app's
  // modules initialize can't abort the process at launch.
  AppModule = require('../App').default;
} catch (e) {
  // eslint-disable-next-line no-console
  console.error('[AppRoot] App failed to load:', e);
}

/** Top-level component: the app, or a plain message if it could not load. */
export default function AppRoot(props) {
  if (!AppModule) {
    return (
      <View style={styles.root}>
        <Text style={styles.title}>משהו השתבש</Text>
        <Text style={styles.subtitle}>סגרו את האפליקציה ופתחו אותה שוב.</Text>
      </View>
    );
  }
  return <AppModule {...props} />;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#181818',
    paddingHorizontal: 24,
  },
  title: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {color: '#ccc', fontSize: 14, textAlign: 'center'},
});
