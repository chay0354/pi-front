import {useEffect, useRef, useState} from 'react';
import {track} from '../analytics/analytics';
import {SvgImage} from '../profile/ProfileParts';
import {attachPlayback} from '../profile/lib/attachPlayback';
import {HERO_NAV_BACK_XML} from '../profile/lib/heroNavFigmaIcons';
import logo from '../assets/elevatevision/logo_white.png';
import poster from '../assets/elevatevision/promo-poster.webp';
import StreamTour from './StreamTour';
import {
  ELEVATE_AUDIENCE,
  ELEVATE_CONTACT_URL,
  ELEVATE_EMAIL,
  ELEVATE_FEATURES,
  ELEVATE_PHONE,
  ELEVATE_PHONE_LABEL,
  ELEVATE_SITE_URL,
  ELEVATE_TOUR,
  ELEVATE_VIDEO_FILE_URL,
  ELEVATE_VIDEO_HLS_URL,
} from './elevateVision';
import styles from './ElevateVisionScreen.module.css';

const ICON_PATHS = {
  rotate: 'M3 12c0-2.8 4-5 9-5s9 2.2 9 5-4 5-9 5M12 17l3-3M12 17l3 3',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  devices: 'M3 5h14v10H3zM7 19h5M18 9h3v10h-5v-3',
  chart: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
  globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  phone: 'M6 3h3l2 5-2.5 1.5a11 11 0 006 6L16 13l5 2v3a3 3 0 01-3 3A15 15 0 013 6a3 3 0 013-3z',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
};

function LineIcon({name, size = 26}) {
  return (
    <svg className={styles.icon} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}

/** Opens with sound, like the app's screen; the browser may only allow it muted. */
function PromoVideo({videoRef: ref}) {
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const start = () => {
      video.muted = false;
      video.play().catch(err => {
        if (err?.name !== 'NotAllowedError') return;
        video.muted = true;
        video.play().catch(() => {});
      });
    };
    video.addEventListener('loadedmetadata', start);
    const detach = attachPlayback(video, ELEVATE_VIDEO_HLS_URL, {fallback: ELEVATE_VIDEO_FILE_URL});
    return () => {
      video.removeEventListener('loadedmetadata', start);
      detach();
    };
  }, [ref]);
  return (
    <video
      ref={ref}
      className={styles.video}
      poster={poster}
      controls
      loop
      playsInline
      preload="auto"
      aria-label="סרטון של Elevate Vision"
    />
  );
}

function CreateTourLink({place}) {
  return (
    <a
      className={styles.cta}
      href={ELEVATE_CONTACT_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => track('partner_link_clicked', {partner: 'elevate_vision', place})}>
      צור סיור וירטואלי
    </a>
  );
}

/** "הצג טלפון" first, like the site's other ads; the number it reveals dials on click. */
function PhoneRow({onContact}) {
  const [revealed, setRevealed] = useState(false);
  const linkRef = useRef(null);
  useEffect(() => {
    if (revealed) linkRef.current?.focus({preventScroll: true});
  }, [revealed]);
  if (!revealed) {
    const reveal = () => {
      onContact('phone_reveal')();
      setRevealed(true);
    };
    return (
      <button type="button" onClick={reveal}>
        <LineIcon name="phone" size={24} />
        <span>הצג טלפון</span>
      </button>
    );
  }
  return (
    <a ref={linkRef} href={`tel:${ELEVATE_PHONE}`} onClick={onContact('phone')}>
      <LineIcon name="phone" size={24} />
      <span dir="ltr">{ELEVATE_PHONE_LABEL}</span>
    </a>
  );
}

/** Elevate Vision's ad, laid out like a company project ad: details on the right, media on the left. */
export default function ElevateVisionScreen({onClose}) {
  const backRef = useRef(null);
  const promoRef = useRef(null);
  const [tourActive, setTourActive] = useState(false);
  useEffect(() => {
    backRef.current?.focus({preventScroll: true});
    track('partner_ad_opened', {partner: 'elevate_vision'});
  }, []);
  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape' && !document.fullscreenElement) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const contact = channel => () => track('partner_contact_clicked', {partner: 'elevate_vision', channel});

  const onTourStart = () => {
    promoRef.current?.pause(); // it has sound
    track('partner_tour_started', {partner: 'elevate_vision'});
  };

  return (
    <div className={styles.screen} dir="rtl" role="dialog" aria-modal="true" aria-label="Elevate Vision">
      <header className={styles.topNav}>
        <button ref={backRef} type="button" className={styles.back} onClick={onClose} aria-label="חזרה">
          <SvgImage xml={HERO_NAV_BACK_XML} width={11} height={16} />
        </button>
      </header>
      <div className={styles.layout}>
        <aside className={styles.aside}>
          <div className={styles.brand}>
            <img src={logo} alt="Elevate Vision" />
            <span className={styles.badge}>פרסומת</span>
          </div>
          <h1 className={styles.title}>הלקוחות מטיילים בנכס עוד לפני שהוא נבנה</h1>
          <p className={styles.lead}>
            Elevate Vision - סטודיו בחזית הטכנולוגיה שמפיק סיורים וירטואליים, הדמיות וסרטים לפרויקטים בנדל״ן. הרוכש
            מסתובב בין החדרים, רואה את הנוף מהחלון ומגיע לפגישה כשהוא כבר מכיר את הבית.
          </p>
          <CreateTourLink place="side" />
          <span className={styles.divider} />
          <ul className={styles.features}>
            {ELEVATE_FEATURES.map(f => (
              <li key={f.title}>
                <LineIcon name={f.icon} />
                <span>
                  <strong>{f.title}</strong>
                  <span>{f.text}</span>
                </span>
              </li>
            ))}
          </ul>
          <span className={styles.divider} />
          <h2 className={styles.subtitle}>למי זה מתאים</h2>
          <div className={styles.tags}>
            {ELEVATE_AUDIENCE.map(label => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <span className={styles.divider} />
          <h2 className={styles.subtitle}>פרטי התקשרות</h2>
          <div className={styles.contact}>
            <a href={ELEVATE_SITE_URL} target="_blank" rel="noopener noreferrer" onClick={contact('website')}>
              <LineIcon name="globe" size={24} />
              <span dir="ltr">elevatevision.co.il</span>
            </a>
            <PhoneRow onContact={contact} />
            <a href={`mailto:${ELEVATE_EMAIL}`} onClick={contact('email')}>
              <LineIcon name="mail" size={24} />
              <span dir="ltr">{ELEVATE_EMAIL}</span>
            </a>
          </div>
        </aside>
        <main className={tourActive ? `${styles.main} ${styles.mainLocked}` : styles.main}>
          <PromoVideo videoRef={promoRef} />
          <h2 className={styles.tourTitle}>סיור לדוגמה</h2>
          <StreamTour tour={ELEVATE_TOUR} title="סיור וירטואלי לדוגמה" onStart={onTourStart} onActive={setTourActive} />
          <div className={styles.ctaRow}>
            <CreateTourLink place="under_tour" />
          </div>
        </main>
      </div>
    </div>
  );
}
