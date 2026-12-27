import {useEffect, useMemo, useRef, useState} from 'react';
import {track} from '../analytics/analytics';
import {featuredMedia} from '../feed/useHome';
import SelectedProjectsScreen from '../home/SelectedProjectsScreen';
import {SvgImage} from '../profile/ProfileParts';
import {attachPlayback} from '../profile/lib/attachPlayback';
import {HERO_NAV_BACK_XML} from '../profile/lib/heroNavFigmaIcons';
import homeLogo from '../assets/homeLogo.png';
import {AppDownloadQr} from './AppDownloadQr';
import {PI_FEATURES, PI_SUPPORT_EMAIL} from './piPromo';
import styles from './PiInfoScreen.module.css';

const ICON_PATHS = {
  home: 'M3 11l9-8 9 8M5 9.5V21h14V9.5M10 21v-6h4v6',
  building: 'M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',
  pro: 'M12 3a4 4 0 100 8 4 4 0 000-8zM4 21c0-4 3.6-7 8-7s8 3 8 7',
  chat: 'M4 4h16v12H10l-5 4v-4H4zM8 8.5h8M8 12h5',
  plus: 'M4 4h16v16H4zM12 8v8M8 12h8',
};

/** Opens with sound; the browser may only allow it muted. */
function PromoVideo({listing, active}) {
  const ref = useRef(null);
  const {videoUrl, fallbackUrl} = useMemo(() => featuredMedia(listing), [listing]);
  useEffect(() => {
    const video = ref.current;
    if (!video) return undefined;
    return attachPlayback(video, videoUrl, {fallback: fallbackUrl});
  }, [videoUrl, fallbackUrl]);
  useEffect(() => {
    const video = ref.current;
    if (!video) return undefined;
    if (!active) {
      video.pause();
      return undefined;
    }
    const start = () => {
      video.play().catch(err => {
        if (err?.name !== 'NotAllowedError') return;
        video.muted = true;
        video.play().catch(() => {});
      });
    };
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      start();
      return undefined;
    }
    video.addEventListener('loadeddata', start, {once: true});
    return () => video.removeEventListener('loadeddata', start);
  }, [active, videoUrl]);
  return (
    <video
      ref={ref}
      className={styles.video}
      poster={listing.main_image_url || undefined}
      controls
      loop
      playsInline
      preload="auto"
      aria-label="סרטון של פאי 2701"
    />
  );
}

/** About PI 2701, laid out like a company ad: details on the right, the promo on the left. */
export default function PiInfoScreen({listing, active, onClose}) {
  const backRef = useRef(null);
  const [projectsOpen, setProjectsOpen] = useState(false);
  useEffect(() => {
    backRef.current?.focus({preventScroll: true});
    track('partner_ad_opened', {partner: 'pi'});
  }, []);
  useEffect(() => {
    if (!active || projectsOpen) return undefined;
    const onKey = e => {
      if (e.key === 'Escape' && !document.fullscreenElement) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, projectsOpen, onClose]);

  return (
    <div className={styles.screen} dir="rtl" role="dialog" aria-modal="true" aria-label="פאי 2701">
      <header className={styles.topNav}>
        <button ref={backRef} type="button" className={styles.back} onClick={onClose} aria-label="חזרה">
          <SvgImage xml={HERO_NAV_BACK_XML} width={11} height={16} />
        </button>
      </header>
      <div className={styles.layout}>
        <aside className={styles.aside}>
          <img className={styles.logo} src={homeLogo} alt="" />
          <h1 className={styles.title}>הכירו את פאי 2701</h1>
          <p className={styles.lead}>
            הרשת החברתית של עולם הנדל״ן. מחפשים, מפרסמים ומתחברים לאנשים הנכונים, הכול במקום אחד.
          </p>
          <button type="button" className={styles.cta} onClick={() => setProjectsOpen(true)}>
            לכל הפרויקטים
          </button>
          <span className={styles.divider} />
          <ul className={styles.features}>
            {PI_FEATURES.map(f => (
              <li key={f.icon}>
                <svg className={styles.icon} width={26} height={26} viewBox="0 0 24 24" aria-hidden>
                  <path d={ICON_PATHS[f.icon]} />
                </svg>
                <span>
                  <strong>{f.title}</strong>
                  <span>{f.text}</span>
                </span>
              </li>
            ))}
          </ul>
          <span className={styles.divider} />
          <h2 className={styles.subtitle}>גם באפליקציה</h2>
          <div className={styles.qr}>
            <AppDownloadQr size={150} />
          </div>
          <a className={styles.mail} href={`mailto:${PI_SUPPORT_EMAIL}`} dir="ltr">
            {PI_SUPPORT_EMAIL}
          </a>
        </aside>
        <main className={styles.main}>
          <PromoVideo listing={listing} active={active && !projectsOpen} />
        </main>
      </div>
      {projectsOpen ? <SelectedProjectsScreen onClose={() => setProjectsOpen(false)} /> : null}
    </div>
  );
}
