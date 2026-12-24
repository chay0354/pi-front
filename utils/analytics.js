/**
 * Product analytics (PostHog, US Cloud). The key is the public, write-only project token.
 *
 * Nothing is created or sent before the terms are accepted: App calls startAnalytics()
 * only then, and every call before that is dropped. Off in dev.
 */
import {Platform} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import PostHog from 'posthog-react-native';
import {eventForApiCall, personPropsForUser, userIdOf} from './analyticsEvents';

const TOKEN =
  String(process.env.EXPO_PUBLIC_POSTHOG_KEY || '').trim() ||
  'phc_vAy637NnnsgrdK9HRPb2j7FoHrbubNjKPdjJzcAYses6';
const HOST =
  String(process.env.EXPO_PUBLIC_POSTHOG_HOST || '').trim() || 'https://us.i.posthog.com';

const IS_WEB = Platform.OS === 'web';
const PLATFORM_PROPS = IS_WEB
  ? {platform: 'web', device_layout: 'phone'}
  : {platform: 'app'};
/** The phone website counts as website traffic; test runs on localhost don't count. */
const enabled =
  !__DEV__ && !(IS_WEB && /^(localhost|127\.)/.test(window.location.hostname));

let client = null;
let identifiedId = null;

/** Analytics must never break the app. */
function safely(run) {
  if (!client) return;
  try {
    run(client);
  } catch (_) {}
}

export function startAnalytics() {
  if (!enabled || client) return;
  try {
    client = new PostHog(TOKEN, {
      host: HOST,
      customStorage: AsyncStorage,
      // Guests stay anonymous events, which are cheaper and have no person profile.
      personProfiles: 'identified_only',
      // App opened / backgrounded: entries and time in the app.
      captureAppLifecycleEvents: true,
      enableSessionReplay: false,
    });
    client.register(PLATFORM_PROPS);
  } catch (_) {
    client = null;
  }
}

export function track(name, props = {}) {
  safely(c => c.capture(name, props));
}

export function trackScreen(name) {
  if (!name) return;
  safely(c => c.screen(name));
}

/** Call whenever the signed-in user changes; null means signed out. */
export function syncAnalyticsUser(user) {
  safely(c => {
    const id = userIdOf(user);
    if (id) {
      identifiedId = id;
      c.identify(id, {$set: personPropsForUser(user)});
    } else if (identifiedId) {
      identifiedId = null;
      c.reset();
      c.register(PLATFORM_PROPS);
    }
  });
}

/** Called by apiFetch after a successful backend call. */
export function trackApiCall(method, url, body) {
  if (!client) return;
  const event = eventForApiCall(method, url, body);
  if (event) track(event.name, event.props);
}
