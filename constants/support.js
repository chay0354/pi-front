/** Tidio project public key for the support chat ("עזרה בצ׳אט"); public, it is part of the widget's URL. */
export const TIDIO_PUBLIC_KEY =
  String(process.env.EXPO_PUBLIC_TIDIO_PUBLIC_KEY || '').trim() || '0ifokhw5mabk66kujpcmjzwqkedp1h8g';

/** Tidio's full-page chat for this project, or null when the key is not set. */
export const tidioChatUrl = () =>
  TIDIO_PUBLIC_KEY ? `https://www.tidio.com/talk/${encodeURIComponent(TIDIO_PUBLIC_KEY)}` : null;

/** Domain of the Tidio project; the in-app widget page is served as if from it. */
export const TIDIO_PAGE_BASE_URL = 'https://pi-web-two.vercel.app/';

function visitorFrom(user) {
  if (!user) return null;
  const email = String(user.email || '').trim().toLowerCase();
  const id = String(user.id || email || '').trim();
  const name = String(
    user.name || user.agent_name || user.contact_person_name || user.company_name || '',
  ).trim();
  if (!id && !email) return null;
  return {distinct_id: id || email, ...(email ? {email} : {}), ...(name ? {name} : {})};
}

/**
 * A page with only the Tidio widget, in Hebrew, opened at once, with the signed-in user identified
 * (so Tidio does not ask for an email). It posts "ready" and "close" to the app.
 */
export function tidioWidgetHtml(user) {
  if (!TIDIO_PUBLIC_KEY) return null;
  const visitor = JSON.stringify(visitorFrom(user)).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#1E1D27;}</style>
</head>
<body>
<script>
  var post = function (m) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(m); };
  var visitor = ${visitor};
  // Tidio prefers the language stored with an earlier visitor over tidioChatLang:
  // once, forget a stored visitor that is not Hebrew so the chat opens in Hebrew.
  try {
    if (!localStorage.getItem('pi_tidio_he_v1')) {
      var keys = Object.keys(localStorage).filter(function (k) { return k.indexOf('tidio_') === 0; });
      var stateKey = keys.filter(function (k) { return /^tidio_state_[^_]+$/.test(k); })[0];
      var lang = '';
      try { lang = String(((JSON.parse(localStorage.getItem(stateKey) || 'null') || {}).visitor || {}).lang || '').toLowerCase(); } catch (e) {}
      if (keys.length && lang !== 'he') keys.forEach(function (k) { localStorage.removeItem(k); });
      localStorage.setItem('pi_tidio_he_v1', '1');
    }
  } catch (e) {}
  if (visitor) document.tidioIdentify = visitor;
  document.tidioChatLang = 'he';
  document.addEventListener('tidioChat-ready', function () {
    window.tidioChatApi.on('close', function () { post('close'); });
    window.tidioChatApi.show();
    window.tidioChatApi.open();
    post('ready');
  });
</script>
<script async src="https://code.tidio.co/${encodeURIComponent(TIDIO_PUBLIC_KEY)}.js" onerror="post('error')"></script>
</body>
</html>`;
}
