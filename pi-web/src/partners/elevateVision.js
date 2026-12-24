/** Elevate Vision, the virtual-tour partner: links, media and copy for the home card and its ad screen. */
import scene1 from '../assets/elevatevision/tour/scene1.webp';
import scene2 from '../assets/elevatevision/tour/scene2.webp';
import scene3 from '../assets/elevatevision/tour/scene3.webp';
import scene4 from '../assets/elevatevision/tour/scene4.webp';

/** Same landing point as the app's Elevate Vision screen. */
export const ELEVATE_CONTACT_URL = 'https://elevatevision.co.il/he/#contact';
export const ELEVATE_SITE_URL = 'https://elevatevision.co.il/he/';
export const ELEVATE_PHONE = '+972529116939';
export const ELEVATE_PHONE_LABEL = '052-911-6939';
export const ELEVATE_EMAIL = 'info@elevatevision.co.il';

/** The promo lives on the pi-front `media-assets` branch; the commit is pinned so the CDN copy never goes stale. */
export const ELEVATE_VIDEO_SOURCES = [
  'https://cdn.jsdelivr.net/gh/chay0354/pi-front@9df7fc15840e6ae6c703dd57653ef6f1f9b33653/elevatevision/promo-720.mp4',
  'https://cdn.jsdelivr.net/gh/chay0354/pi-front@78a438546471f40ed0e8e5f9092c8d4d850edc8d/elevatevision/promo.mp4',
  'https://raw.githubusercontent.com/chay0354/pi-front/media-assets/elevatevision/promo.mp4',
];

/** Elevate Vision's own sample tour (from elevatevision.co.il/he/expertise/3d-tours). */
export const ELEVATE_TOUR = {
  first: 'living',
  scenes: [
    {
      id: 'living',
      label: 'סלון ומטבח',
      image: scene1,
      hotSpots: [{pitch: -13.55, yaw: -132.33, to: 'pool'}],
    },
    {
      id: 'pool',
      label: 'מרפסת ובריכה',
      image: scene2,
      hotSpots: [
        {pitch: -6.24, yaw: -34.8, to: 'beach'},
        {pitch: -10.26, yaw: 121.79, to: 'living'},
      ],
    },
    {id: 'beach', label: 'החוף', image: scene3, hotSpots: [{pitch: 14.02, yaw: 97.51, to: 'pool'}]},
    {id: 'air', label: 'מבט מהאוויר', image: scene4, pitch: -12, hotSpots: []},
  ],
};

export const ELEVATE_FEATURES = [
  {icon: 'rotate', title: 'סיור 360°', text: 'עוברים מחדר לחדר ומסתכלים לכל כיוון, גם בבית שעוד לא נבנה.'},
  {icon: 'cube', title: 'הדמיות פנים וחוץ', text: 'תמונות וסרטים שמראים חומרים, אור ונוף כמו במציאות.'},
  {icon: 'devices', title: 'פועל בכל מכשיר', text: 'נפתח בדפדפן במחשב, בטאבלט ובנייד, בלי להתקין אפליקציה.'},
  {icon: 'chart', title: 'פלטפורמת מכירות', text: 'בחירת דירה לפי קומה, גודל ונוף, עם זמינות ומחירים.'},
];

export const ELEVATE_AUDIENCE = ['יזמי נדל״ן', 'חברות בנייה', 'אדריכלים', 'התחדשות עירונית', 'מעצבי פנים', 'משרדי מכירות'];
