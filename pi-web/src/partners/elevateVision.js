/** Elevate Vision, the virtual-tour partner: links, media and copy for the home card and its ad screen. */
import tourCover from '../assets/elevatevision/three-towers.webp';

/** Same landing point as the app's Elevate Vision screen. */
export const ELEVATE_CONTACT_URL = 'https://elevatevision.co.il/he/#contact';
export const ELEVATE_SITE_URL = 'https://elevatevision.co.il/he/';
export const ELEVATE_PHONE = '+972529116939';
export const ELEVATE_PHONE_LABEL = '052-911-6939';
export const ELEVATE_EMAIL = 'info@elevatevision.co.il';

/**
 * The promo, "Three Towers" with Hebrew subtitles. Same video as the app's utils/elevatePromo.js.
 * It lives on the pi-front `media-assets` branch; the commit is pinned so the CDN copy never goes stale.
 */
export const ELEVATE_VIDEO_SOURCES = [
  'https://cdn.jsdelivr.net/gh/chay0354/pi-front@dadcb4c7094463aa99b43311f3967c9f84cad519/elevatevision/three-towers-540.mp4',
  'https://raw.githubusercontent.com/chay0354/pi-front/dadcb4c7094463aa99b43311f3967c9f84cad519/elevatevision/three-towers-540.mp4',
];

/** Sample tour, "Three Towers": streamed live. Same link as the app's screens/ElevateVisionScreen.js. */
export const ELEVATE_TOUR = {
  url: 'https://share.streampixel.io/6b328b673021efdb2b8ba046',
  cover: tourCover,
};

export const ELEVATE_FEATURES = [
  {icon: 'rotate', title: 'סיור 360°', text: 'עוברים מחדר לחדר ומסתכלים לכל כיוון, גם בבית שעוד לא נבנה.'},
  {icon: 'cube', title: 'הדמיות פנים וחוץ', text: 'תמונות וסרטים שמראים חומרים, אור ונוף כמו במציאות.'},
  {icon: 'devices', title: 'פועל בכל מכשיר', text: 'נפתח בדפדפן במחשב, בטאבלט ובנייד, בלי להתקין אפליקציה.'},
  {icon: 'chart', title: 'פלטפורמת מכירות', text: 'בחירת דירה לפי קומה, גודל ונוף, עם זמינות ומחירים.'},
];

export const ELEVATE_AUDIENCE = ['יזמי נדל״ן', 'חברות בנייה', 'אדריכלים', 'התחדשות עירונית', 'מעצבי פנים', 'משרדי מכירות'];
