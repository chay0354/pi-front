import {useEffect, useRef} from 'react';
import {isReduceMotion} from '../a11y/prefs';
import logo from '../assets/elevatevision/logo_white.png';
import apartmentPoster from '../assets/elevatevision/apartment.webp';
import apartmentVideo from '../assets/elevatevision/apartment.mp4';
import styles from './ElevateVisionCard.module.css';

/** Home side-card ad: a 3D apartment seen from above, turning slowly. Opens the Elevate Vision screen. */
export default function ElevateVisionCard({side = 'left', onOpen, fading = false, onHover}) {
  const videoRef = useRef(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video || isReduceMotion()) return undefined;
    // React doesn't write the `muted` attribute, and browsers block autoplay without it.
    video.muted = true;
    video.defaultMuted = true;
    const play = () => video.play().catch(() => {});
    play();
    video.addEventListener('canplay', play);
    return () => video.removeEventListener('canplay', play);
  }, []);
  return (
    <button
      type="button"
      className={`${styles.card} ${styles[side]} ${fading ? styles.fading : ''}`}
      aria-label="פרסומת: הפקת סיור וירטואלי עם Elevate Vision"
      onClick={onOpen}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}>
      <span className={styles.content}>
        <span className={styles.halo} />
        <video ref={videoRef} className={styles.model} src={apartmentVideo} poster={apartmentPoster} loop muted playsInline preload="auto" tabIndex={-1} aria-hidden />
        <img className={styles.logo} src={logo} alt="" />
        <span className={styles.badge}>פרסומת</span>
        <span className={styles.cta} dir="rtl">
          להפקת סיור וירטואלי
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
            <path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>
    </button>
  );
}
