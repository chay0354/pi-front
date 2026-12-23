/**
 * Which backend calls count as product events, and what is sent with each one.
 * No names, emails, phones, message text or search text: only ids, types and counts.
 * The website has the same table in pi-web/src/analytics/events.js. Keep them in sync,
 * so one PostHog report covers both.
 */

const UUID = '([0-9a-fA-F-]{36})';

function listingProps(body) {
  const props = {};
  if (body.category != null && body.category !== '') props.category = Number(body.category);
  if (body.subscription_type) props.account_type = String(body.subscription_type);
  if (body.purpose) props.purpose = String(body.purpose);
  return props;
}

const isPostBody = body => body.feed_post === true || body.feed_post === 'true';

/** [method, path, event name or (body) => name, (body, match) => props] */
const RULES = [
  ['POST', '/api/subscription/submit', 'signup_started', b => ({flow: 'business', account_type: b.subscriptionType})],
  ['POST', '/api/users/register-regular/send-code', 'signup_started', () => ({flow: 'private', account_type: 'user'})],
  ['POST', '/api/users/register-regular', 'signup_completed', () => ({flow: 'private', account_type: 'user', method: 'password'})],
  ['POST', '/api/subscription/verify(?:-skip-test)?', 'signup_completed', () => ({flow: 'business', method: 'password'})],
  ['POST', '/api/auth/login', 'logged_in', () => ({method: 'password'})],
  ['POST', '/api/subscription/apply-promo-code', 'promo_code_applied', b => ({promo_code: b.code ? String(b.code).trim().toUpperCase() : undefined})],
  [
    'POST',
    '/api/listings',
    b => {
      if (b.status && b.status !== 'published') return 'listing_draft_saved';
      return isPostBody(b) ? 'post_published' : 'listing_published';
    },
    listingProps,
  ],
  ['POST', `/api/listings/${UUID}/view`, 'listing_viewed', (b, m) => ({listing_id: m[1]})],
  ['POST', `/api/listings/${UUID}/share`, 'listing_shared', (b, m) => ({listing_id: m[1]})],
  ['POST', `/api/listings/${UUID}/like`, 'listing_saved', (b, m) => ({listing_id: m[1]})],
  ['POST', `/api/posts/${UUID}/like`, 'post_liked', (b, m) => ({listing_id: m[1]})],
  ['POST', `/api/posts/${UUID}/comments`, 'post_commented', (b, m) => ({listing_id: m[1]})],
  ['POST', '/api/chat/messages', 'chat_message_sent', b => ({listing_id: b.listing_id || undefined, group: false})],
  ['POST', '/api/chat/group-messages', 'chat_message_sent', () => ({group: true})],
  ['POST', '/api/stories', 'story_published', () => ({})],
  ['POST', '/api/follows/request', 'follow_requested', () => ({})],
  ['POST', '/api/reviews', 'review_submitted', b => ({rating: b.rating != null ? Number(b.rating) : undefined})],
].map(([method, path, name, props]) => ({method, re: new RegExp(`^${path}/?$`), name, props}));

function parseBody(body) {
  if (typeof body !== 'string' || !body) return {};
  try {
    const parsed = JSON.parse(body);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function pathOf(url) {
  const withoutHost = String(url || '').replace(/^[a-z]+:\/\/[^/]+/i, '');
  return withoutHost.split(/[?#]/)[0];
}

/** The event for a successful backend call, or null when the call is not a product event. */
export function eventForApiCall(method, url, body) {
  const verb = String(method || 'GET').toUpperCase();
  if (verb === 'GET') return null;
  const path = pathOf(url);
  for (const rule of RULES) {
    if (rule.method !== verb) continue;
    const match = rule.re.exec(path);
    if (!match) continue;
    const data = parseBody(body);
    return {
      name: typeof rule.name === 'function' ? rule.name(data) : rule.name,
      props: rule.props(data, match),
    };
  }
  return null;
}

function toList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [value];
  } catch {
    return [value];
  }
}

/** Person properties for the B2B / B2C / profession breakdowns. Nothing that names the person. */
export function personPropsForUser(user) {
  const type = String(user?.subscription_type || user?.subscriptionType || 'user');
  const props = {account_type: type, segment: type === 'user' ? 'B2C' : 'B2B'};
  if (type === 'professional') {
    const professions = toList(user?.types).map(String).filter(Boolean);
    if (professions.length) {
      props.profession = professions[0];
      props.professions = professions;
    }
  }
  if (user?.promo_code) props.promo_code = String(user.promo_code).toUpperCase();
  if (user?.created_at) props.signed_up_at = user.created_at;
  return props;
}

export function userIdOf(user) {
  const id = user?.id ?? user?.subscription_id;
  return id != null && String(id).trim() ? String(id).trim() : null;
}
