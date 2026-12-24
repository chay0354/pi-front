// Lazy bundles are multipart/mixed and start with a carriage return.
// The iOS dev client parses that body as JavaScript and fails on `\r`.
process.env.EXPO_NO_METRO_LAZY = '1';

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Keep Metro on the default port (8081). The Android dev build asks 10.0.2.2:8081.
// A custom port here causes 404: /.expo/.virtual-metro-entry.bundle (nothing listening on 8081).

// Allow .mjs so Metro can resolve packages like @supabase/supabase-js (fixes 500 / MIME type error on web bundle)
const { sourceExts } = config.resolver;
config.resolver = {
  ...config.resolver,
  sourceExts: [...(sourceExts || []), 'mjs'],
};

// Phone website: a few react-native-web files are replaced so styles, text,
// scrolling, alerts, links, sharing and the keyboard behave as in the iOS app. See web/rnw/.
const path = require('path');
const RNW_REPLACEMENTS = {
  'exports/StyleSheet/preprocess': 'preprocess.js',
  'modules/createDOMProps/index': 'createDOMProps.js',
  'modules/dismissKeyboard/index': 'dismissKeyboard.js',
  'exports/ScrollView/ScrollViewBase': 'ScrollViewBase.js',
  'exports/TextInput/index': 'TextInput.js',
  'exports/Alert/index': 'Alert.js',
  'exports/Dimensions/index': 'Dimensions.js',
  'exports/Keyboard/index': 'Keyboard.js',
  'exports/KeyboardAvoidingView/index': 'KeyboardAvoidingView.js',
  'exports/Linking/index': 'Linking.js',
  'exports/RefreshControl/index': 'RefreshControl.js',
  'exports/Share/index': 'Share.js',
};
const ORIGINAL = '?original';
const defaultResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const resolve = defaultResolveRequest || context.resolveRequest;
  if (platform !== 'web') return resolve(context, moduleName, platform);
  if (moduleName.endsWith(ORIGINAL)) {
    return resolve(context, moduleName.slice(0, -ORIGINAL.length), platform);
  }
  const resolved = resolve(context, moduleName, platform);
  const file = (resolved.filePath || '').split(path.sep).join('/');
  if (/expo-av\/build\/ExponentVideo\.web\.js$/.test(file)) {
    return {
      type: 'sourceFile',
      filePath: path.join(__dirname, 'web/rnw/ExponentVideo.js'),
    };
  }
  if (/react-native-safe-area-context\/.+\/NativeSafeAreaProvider\.web\.(js|tsx)$/.test(file)) {
    return {
      type: 'sourceFile',
      filePath: path.join(__dirname, 'web/rnw/SafeAreaProvider.js'),
    };
  }
  const match = /react-native-web\/dist\/(?:cjs\/)?(.+)\.js$/.exec(file);
  const replacement = match && RNW_REPLACEMENTS[match[1]];
  return replacement
    ? {type: 'sourceFile', filePath: path.join(__dirname, 'web/rnw', replacement)}
    : resolved;
};

module.exports = config;
