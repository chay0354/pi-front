/**
 * Real welcome message that each new account receives when the account is created.
 * Single source of truth for the first message from Pi 2701.
 */
export const DEFAULT_WELCOME_MESSAGE = {
  fullText:
    'ברוכים הבאים לפאי 2701\n\nהרשת החברתית של עולם הנדל"ן.\nכאן תוכלו לפרסם ולחפש נכסים,\nלשוחח בצ\'אט פאי, לקבל פניות\nישירות למודעות שלכם ולהיחשף\nלאנשי מקצוע מובילים בתחום.\nאז קדימה, התחילו לגלוש, להתחבר\nולבנות את החיבור הנדל"ני הבא\nשלכם.\nפאי - זה פשוט... פשוט !',
  preview: 'ברוכים הבאים לפאי 2701 הרשת החברתית של עולם הנדל"ן....',
  time: '12:30',
  senderName: 'pi',
  senderLabel: {pi: 'Pi', num: '-2701-'},
};

export function getConversationWithWelcomeMessage(id = '1', name = 'pi') {
  return {
    id,
    name,
    preview: DEFAULT_WELCOME_MESSAGE.preview,
    time: DEFAULT_WELCOME_MESSAGE.time,
  };
}

export const CHAT_PEER_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const PROFESSIONAL_UPDATES_SENDER_EMAIL = 'updates@pi-professional-alerts.internal';
/** System sender for broker "עדכון נכסים חדשים" alerts (sync with pi-back server.js). */
export const PROPERTY_ALERTS_SENDER_EMAIL = 'alerts@pi-property-alerts.internal';
const SYSTEM_UPDATE_SENDERS = new Set([PROFESSIONAL_UPDATES_SENDER_EMAIL, PROPERTY_ALERTS_SENDER_EMAIL]);

/** Direct chat with a system updates bot (post updates / new-property alerts): gold ring, read-only. */
export function isProfessionalUpdatesConversation(conv) {
  if (!conv || conv.isGroup === true || conv.id === '1') return false;
  const fromApi = conv.otherUserEmail != null ? String(conv.otherUserEmail).trim().toLowerCase() : '';
  if (SYSTEM_UPDATE_SENDERS.has(fromApi)) return true;
  const rawId = conv.id != null ? String(conv.id).trim().toLowerCase() : '';
  return SYSTEM_UPDATE_SENDERS.has(rawId);
}

export function normalizeConversationForOpen(conv) {
  if (!conv) return conv;
  if (conv.id === '1' || conv.name === 'pi') return conv;

  const rawId = conv.id != null ? String(conv.id).trim() : '';
  const rawConvId = conv.conversationId != null ? String(conv.conversationId).trim() : '';
  const idIsEmail = rawId.includes('@');
  const idIsUuid = !idIsEmail && CHAT_PEER_UUID_RE.test(rawId);
  const fromApi = conv.otherUserEmail != null ? String(conv.otherUserEmail).trim() : '';
  /**
   * A UUID id is either a conversation id or a peer's subscription id. When the caller names the peer
   * (otherUserEmail) the id is that peer, not a conversation: treating a subscription id as a
   * conversation id makes the server answer "Not a participant" and the thread loses its messages.
   */
  const idIsPeer = !!fromApi && fromApi.toLowerCase() === rawId.toLowerCase();
  const conversationId = rawConvId || (idIsUuid && !idIsPeer ? rawId : '') || null;
  const otherUserEmail = fromApi
    ? fromApi.toLowerCase()
    : idIsEmail
      ? rawId.toLowerCase()
      : idIsUuid && rawId !== conversationId
        ? rawId.toLowerCase()
        : null;
  const listId = otherUserEmail || conversationId || rawId || conv.id;

  return {
    ...conv,
    id: listId,
    conversationId,
    otherUserEmail,
  };
}
