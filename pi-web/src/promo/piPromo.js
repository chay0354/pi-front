import {isAdsListingRecord} from '../profile/lib/listingShape';

/**
 * The "pi" account: PI 2701's own promo. Its video always opens Home's featured
 * card, and its ad opens an info screen about PI instead of a project page.
 */
export const PI_ACCOUNT_ID = '31415926-2701-4000-8000-000000000001';

export function isPiPromoListing(listing) {
  return String(listing?.subscription_id || listing?.owner_id || '') === PI_ACCOUNT_ID;
}

/** The promo ad itself, not the account's profile. */
export function isPiPromoAd(payload) {
  return isPiPromoListing(payload) && String(payload.id) !== PI_ACCOUNT_ID && isAdsListingRecord(payload);
}

export const PI_SUPPORT_EMAIL = 'info@pi2701.co.il';

export const PI_FEATURES = [
  {icon: 'home', title: 'כל הנדל״ן במקום אחד', text: 'דירות, משרדים, מסחר, קרקעות, יוקרה, נופש ודירות שותפים.'},
  {icon: 'building', title: 'פרויקטים חדשים', text: 'סרטונים ופרטים על פרויקטים ישירות מהחברות שבונות אותם.'},
  {icon: 'search', title: 'חיפוש חכם עם Pi AI', text: 'כותבים במילים שלכם מה אתם מחפשים ומקבלים מודעות מתאימות.'},
  {icon: 'pro', title: 'בעלי מקצוע', text: 'מתווכים, עורכי דין, שמאים, אדריכלים ועוד, עם דירוגים.'},
  {icon: 'chat', title: 'צ׳אט פאי', text: 'מדברים ישירות עם המפרסמים ועם בעלי המקצוע.'},
  {icon: 'plus', title: 'פרסום מודעות', text: 'מעלים סרטון או תמונות והמודעה מופיעה בפיד.'},
];
