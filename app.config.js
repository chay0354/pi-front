// Single source of truth for Expo (static app.json removed — avoid drift).
// Config as JS so Hebrew strings keep correct UTF-8 when manifest is served (avoids Windows encoding issues).
const fs = require('fs');
const path = require('path');
const { withMainApplication, withInfoPlist } = require('@expo/config-plugins');

const GOOGLE_IOS_URL_SCHEME =
  'com.googleusercontent.apps.965378472819-nfjkaacsv3df931eviblavrkcr5hqoga';

/**
 * google-signin v10's plugin only reads the scheme from GoogleService-Info.plist,
 * which this app doesn't ship. Without the reversed client ID registered,
 * GIDSignIn throws an NSException and the app closes on tap.
 */
function withGoogleIosUrlScheme(config) {
  return withInfoPlist(config, c => {
    const types = Array.isArray(c.modResults.CFBundleURLTypes)
      ? c.modResults.CFBundleURLTypes
      : [];
    const has = types.some(t =>
      (t.CFBundleURLSchemes || []).includes(GOOGLE_IOS_URL_SCHEME),
    );
    if (!has) types.push({ CFBundleURLSchemes: [GOOGLE_IOS_URL_SCHEME] });
    c.modResults.CFBundleURLTypes = types;
    return c;
  });
}

/** FCM config for Android push — download from Firebase console (project settings → Android app com.pi.frontend). */
const androidGoogleServicesFile = fs.existsSync(
  path.join(__dirname, 'google-services.json'),
)
  ? './google-services.json'
  : undefined;

/** Dev client loads /index.bundle — avoids Metro rewrite of .expo/.virtual-metro-entry if RN CLI drops it. */
function withAndroidIndexDevEntry(config) {
  return withMainApplication(config, async c => {
    const contents = c.modResults.contents;
    if (typeof contents === 'string') {
      c.modResults.contents = contents.replace(
        /getJSMainModuleName\(\)\s*:\s*String\s*=\s*"\.expo\/\.virtual-metro-entry"/,
        'getJSMainModuleName(): String = "index"',
      );
    }
    return c;
  });
}

/** Force Hebrew RTL layout on Android regardless of device system language. */
function withAndroidForceRtl(config) {
  return withMainApplication(config, async c => {
    let contents = c.modResults.contents;
    if (typeof contents !== 'string') return c;

    if (!contents.includes('com.facebook.react.modules.i18nmanager.I18nUtil')) {
      contents = contents.replace(
        /import com\.facebook\.react\.ReactHost\n/,
        'import com.facebook.react.ReactHost\nimport com.facebook.react.modules.i18nmanager.I18nUtil\n',
      );
    }

    if (!contents.includes('sharedI18nUtilInstance')) {
      contents = contents.replace(
        /super\.onCreate\(\)/,
        `super.onCreate()
    val sharedI18nUtilInstance = I18nUtil.getInstance()
    sharedI18nUtilInstance.allowRTL(applicationContext, true)
    sharedI18nUtilInstance.forceRTL(applicationContext, true)`,
      );
    }

    c.modResults.contents = contents;
    return c;
  });
}

module.exports = {
  expo: {
    name: 'pi 2701',
    slug: 'pi-frontend',
    // 1.0.12: Expo SDK 54. runtimeVersion follows this, so OTAs made for the
    // SDK 50 build (1.0.11) never reach this build and the other way round.
    version: '1.0.12',
    runtimeVersion: { policy: 'appVersion' },
    // Keep the legacy architecture for now (SDK 54 is the last SDK that allows it).
    newArchEnabled: false,
    updates: {
      url: 'https://u.expo.dev/76dac87d-af46-4a44-96a6-88fa003f32b0',
      fallbackToCacheTimeout: 0,
    },
    scheme: 'pifrontend',
    orientation: 'portrait',
    icon: './assets/app-icon/AppLogo-noborder-1024.png',
    userInterfaceStyle: 'light',
    splash: {
      image: './assets/SplashScreen.png',
      resizeMode: 'cover',
      backgroundColor: '#1e1d27',
    },
    // Dark opaque nav bar; MainActivity pads the app above it so the screen's
    // bottom border sits exactly where the Android toolbar starts.
    androidNavigationBar: {
      backgroundColor: '#1e1d27',
      barStyle: 'light-content',
    },
    assetBundlePatterns: ['**/*'],
    ios: {
      // Must match the PI 2701 app in App Store Connect (Apple rejects a changed bundle id).
      bundleIdentifier: 'app.pi2701.com',
      usesAppleSignIn: true,
      supportsTablet: false,
      ...(process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY
        ? {
          config: {
            googleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_KEY,
          },
        }
        : {}),
      buildNumber: '1',
      infoPlist: {
        CFBundleDevelopmentRegion: 'he',
        UIViewSemanticContentAttribute: 'ForceRightToLeft',
        NSCameraUsageDescription:
          'אנחנו צריכים גישה למצלמה כדי לצלם תמונות וסרטונים לפוסט',
        NSPhotoLibraryUsageDescription:
          'אנחנו צריכים גישה לספריית התמונות כדי להעלות תמונות וסרטונים',
        NSPhotoLibraryAddOnlyUsageDescription:
          'אנחנו צריכים גישה לספריית התמונות כדי להוסיף תמונות',
        NSMicrophoneUsageDescription:
          'אנחנו צריכים גישה למיקרופון כדי לשלוח הודעות קול',
        NSLocationWhenInUseUsageDescription:
          'אנחנו צריכים גישה למיקום שלך כדי לסנן מודעות לפי מרחק ממך',
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      package: 'com.pi.frontend',
      versionCode: 48,
      intentFilters: [
        {
          action: 'VIEW',
          category: ['BROWSABLE', 'DEFAULT'],
          data: [
            { scheme: 'pifrontend', host: 'post', pathPrefix: '/' },
          ],
        },
        {
          action: 'VIEW',
          autoVerify: true,
          category: ['BROWSABLE', 'DEFAULT'],
          data: [
            {
              scheme: 'https',
              host: 'pi-back.vercel.app',
              pathPrefix: '/p/',
            },
          ],
        },
      ],
      supportsRTL: true,
      softwareKeyboardLayoutMode: 'resize',
      icon: './assets/app-icon/AppLogo-noborder-1024.png',
      adaptiveIcon: {
        foregroundImage: './assets/app-icon/adaptive-foreground-safe.png',
        backgroundColor: '#1e1d27',
      },
      permissions: [
        'CAMERA',
        // Only Android 9 and older, where the camera needs it.
        'WRITE_EXTERNAL_STORAGE',
        'RECORD_AUDIO',
        'ACCESS_FINE_LOCATION',
        'ACCESS_COARSE_LOCATION',
        'POST_NOTIFICATIONS',
      ],
      // Photos come from Android's own picker, which needs no permission; Google
      // Play rejects READ_MEDIA_* in apps that only let the user pick.
      blockedPermissions: [
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.READ_MEDIA_IMAGES',
        'android.permission.READ_MEDIA_VIDEO',
        'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
        // The dev menu's overlay; not in the released app.
        ...(String(process.env.EAS_BUILD_PROFILE || '').startsWith('production')
          ? ['android.permission.SYSTEM_ALERT_WINDOW']
          : []),
      ],
      ...(androidGoogleServicesFile
        ? { googleServicesFile: androidGoogleServicesFile }
        : {}),
      ...(process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY
        ? {
          config: {
            googleMaps: {
              apiKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY,
            },
          },
        }
        : {}),
    },
    web: {
      favicon: './assets/logo.png',
      bundler: 'metro', // one server at / so browser gets the app, not manifest JSON
    },
    plugins: [
      'expo-dev-client',
      'expo-font',
      'expo-secure-store',
      'expo-document-picker',
      'expo-apple-authentication',
      // Feed / ad / story playback (Mux HLS); replaces expo-av for those.
      'expo-video',
      // Crash and error reports (sentry.io, org chay-9q, project pi-app).
      [
        '@sentry/react-native/expo',
        { organization: 'chay-9q', project: 'pi-app', url: 'https://sentry.io/' },
      ],
      ['expo-notifications', { color: '#F7C63A' }],
      [
        'expo-location',
        {
          locationWhenInUsePermission:
            'אנחנו צריכים גישה למיקום שלך כדי לסנן מודעות לפי מרחק ממך',
        },
      ],
      [
        'expo-build-properties',
        {
          android: {
            // Only needed for local dev against http://localhost — never ship to production.
            usesCleartextTraffic: process.env.NODE_ENV !== 'production',
            // SDK/NDK/Kotlin versions come from Expo SDK 54 defaults (RN 0.81 needs compileSdk 36).
          },
          ios: {
            // Apple requires iOS 15.0+ deployment target from April 2027.
            deploymentTarget: '15.1',
          },
        },
      ],
      '@react-native-google-signin/google-signin',
      withGoogleIosUrlScheme,
      withAndroidIndexDevEntry,
      withAndroidForceRtl,
      // Xcode 26: every pod must target iOS 15+, same as the app.
      ['./plugins/withIosPodsDeploymentTarget', { deploymentTarget: '15.1' }],
      './plugins/withAndroidBootSplash',
      // Survives EAS prebuild (.easignore drops local android/) — pads app above system nav.
      './plugins/withAndroidNavBarInset',
      './plugins/withAndroidLargeHeap',
    ],
    extra: {
      apiUrl:
        process.env.EXPO_PUBLIC_API_URL || 'https://pi-back.vercel.app',
      eas: {
        projectId: '76dac87d-af46-4a44-96a6-88fa003f32b0',
      },
      supabaseUrl:
        process.env.EXPO_PUBLIC_SUPABASE_URL ||
        'https://opxeruasowoaybceskyp.supabase.co',
      supabaseAnonKey:
        process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9weGVydWFzb3dvYXliY2Vza3lwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Njk1MDYyMzcsImV4cCI6MjA4NTA4MjIzN30.pJAaMued3jpnmS9D1pt6zmpNytcvzkhBVBk-TBQFs8w',
    },
  },
};
