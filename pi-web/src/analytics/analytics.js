/**
 * Product analytics (PostHog, US Cloud).
 *
 * The site promises no tracking before consent, so the library is downloaded and
 * started only after the visitor approves cookies ("אישור"). Calls made earlier are dropped.
 */
import {POSTHOG_HOST, POSTHOG_KEY} from '../publicConfig';
import {COOKIE_CONSENT_KEY} from '../components/cookieConsentKey';
import {eventForApiCall, personPropsForUser, userIdOf} from './events';

const enabled = import.meta.env.PROD;

let client = null;
let loading = null;
let identifiedId = null;
let latestUser = null;
let latestScreen = null;

/** Analytics must never break the site. */
function safely(run) {
  if (!client) return;
  try {
    run(client);
  } catch {
    /* ignore */
  }
}

async function start() {
  if (!enabled || client || loading) return;
  loading = import('posthog-js');
  try {
    const {default: posthog} = await loading;
    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      // Guests stay anonymous events, which are cheaper and have no person profile.
      person_profiles: 'identified_only',
      // The site has one URL, so screens are sent by name from trackScreen().
      capture_pageview: false,
      capture_pageleave: true,
      autocapture: false,
      disable_session_recording: true,
      disable_surveys: true,
    });
    posthog.opt_in_capturing({captureEventName: false});
    posthog.register({platform: 'web'});
    client = posthog;
    syncAnalyticsUser(latestUser);
    if (latestScreen) trackScreen(latestScreen);
  } catch {
    client = null;
  } finally {
    loading = null;
  }
}

function applyConsent(choice) {
  if (choice === 'all') {
    if (client) safely(c => c.opt_in_capturing({captureEventName: false}));
    else start();
  } else if (client) {
    safely(c => c.opt_out_capturing());
  }
}

export function setupAnalytics() {
  window.addEventListener('pi-cookie-consent', e => applyConsent(e.detail));
  try {
    applyConsent(window.localStorage.getItem(COOKIE_CONSENT_KEY));
  } catch {
    /* storage unavailable: wait for the visitor's choice */
  }
}

export function track(name, props = {}) {
  safely(c => c.capture(name, props));
}

export function trackScreen(name) {
  latestScreen = name;
  safely(c => c.capture('$pageview', {screen: name, $screen_name: name}));
}

/** Call whenever the signed-in user changes; null means signed out. */
export function syncAnalyticsUser(user) {
  latestUser = user;
  safely(c => {
    const id = userIdOf(user);
    if (id) {
      identifiedId = id;
      c.identify(id, personPropsForUser(user));
    } else if (identifiedId) {
      identifiedId = null;
      c.reset();
      c.register({platform: 'web'});
    }
  });
}

/** Called by apiFetch after a successful backend call. */
export function trackApiCall(method, url, body) {
  if (!client) return;
  const event = eventForApiCall(method, url, body);
  if (event) track(event.name, event.props);
}
