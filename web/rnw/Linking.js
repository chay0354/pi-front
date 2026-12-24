/**
 * Phone website: links open as they do in the app. react-native-web opens
 * every address in a new tab and always reports success, so `whatsapp://` gave
 * an empty tab and the https fallback never ran.
 */
import Linking from 'react-native-web/dist/exports/Linking/index?original';

/** Handed to the phone itself; the page stays where it is. */
const PHONE_SCHEMES = ['tel:', 'mailto:', 'sms:'];
const WEB_SCHEMES = ['http:', 'https:', 'blob:', 'data:'];

const parse = url => {
  try {
    return new URL(String(url), window.location.href);
  } catch {
    return null;
  }
};

Linking.canOpenURL = url => {
  const target = parse(url);
  return Promise.resolve(
    !!target && [...PHONE_SCHEMES, ...WEB_SCHEMES].includes(target.protocol),
  );
};

Linking.openURL = url => {
  const target = parse(url);
  if (target && PHONE_SCHEMES.includes(target.protocol)) {
    window.location.href = target.href;
    return Promise.resolve(true);
  }
  if (!target || !WEB_SCHEMES.includes(target.protocol)) {
    return Promise.reject(new Error(`Unable to open URL: ${url}`));
  }
  const tab = window.open(target.href, '_blank');
  if (tab) {
    try {
      tab.opener = null;
    } catch {
      /* already on another site */
    }
  } else {
    // Blocked as a pop-up (the tap was too long ago): use this tab.
    window.location.href = target.href;
  }
  return Promise.resolve(true);
};

export default Linking;
