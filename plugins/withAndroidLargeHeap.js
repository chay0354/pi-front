/**
 * After a long session (feed, ads, maps) Android stopped drawing some images.
 * The image library's cache is a share of the app heap, so ask for the large one.
 */
const {AndroidConfig, withAndroidManifest} = require('@expo/config-plugins');

module.exports = function withAndroidLargeHeap(config) {
  return withAndroidManifest(config, c => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(c.modResults);
    app.$['android:largeHeap'] = 'true';
    return c;
  });
};
