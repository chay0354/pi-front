import {TIDIO_PUBLIC_KEY} from '../publicConfig';

/**
 * Support chat ("עזרה בצ׳אט") on Tidio. The widget loads on first use and stays hidden
 * unless the user opened it from the menu, so no floating bubble covers the site.
 */

let loading = null;

export const isSupportChatConfigured = () => !!TIDIO_PUBLIC_KEY;

function visitorFrom(user) {
  if (!user) return null;
  const email = String(user.email || '').trim().toLowerCase();
  const id = String(user.id || email || '').trim();
  const name = String(user.name || user.agent_name || user.contact_person_name || user.company_name || '').trim();
  if (!id && !email) return null;
  return {distinct_id: id || email, ...(email ? {email} : {}), ...(name ? {name} : {})};
}

function loadTidio(user) {
  if (window.tidioChatApi) return Promise.resolve(window.tidioChatApi);
  if (loading) return loading;
  const visitor = visitorFrom(user);
  if (visitor) document.tidioIdentify = visitor;
  // Hebrew widget whatever the browser's language.
  document.tidioChatLang = 'he';
  loading = new Promise((resolve, reject) => {
    document.addEventListener(
      'tidioChat-ready',
      () => {
        const api = window.tidioChatApi;
        api.on('close', () => api.hide());
        resolve(api);
      },
      {once: true},
    );
    const script = document.createElement('script');
    script.src = `https://code.tidio.co/${encodeURIComponent(TIDIO_PUBLIC_KEY)}.js`;
    script.async = true;
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('Tidio failed to load'));
    };
    document.body.appendChild(script);
  });
  return loading;
}

/** Opens the support chat. Returns false when it cannot (not configured, or Tidio did not load). */
export async function openSupportChat(user) {
  if (!isSupportChatConfigured()) return false;
  try {
    const api = await loadTidio(user);
    const visitor = visitorFrom(user);
    if (visitor) api.setVisitorData(visitor);
    api.show();
    api.open();
    return true;
  } catch {
    return false;
  }
}
