import {useEffect, useRef, useState} from 'react';
import styles from './StreamTour.module.css';

/**
 * The running tour. While it has the keyboard, `onActive(true)` lets the page around
 * it stop scrolling: a key or wheel the player doesn't consume (arrows, space) would
 * otherwise scroll the page. Its document is another site's, so this can't be done
 * by catching the keys here.
 */
function Player({tour, title, onActive}) {
  const ref = useRef(null);
  useEffect(() => {
    const frame = ref.current;
    const sync = () => onActive(document.activeElement === frame);
    // Focus going into or out of the frame reaches this page as the window's blur and focus.
    const later = () => setTimeout(sync, 0);
    // Focus given before the player's page has loaded doesn't carry over to it.
    const take = () => {
      frame.blur();
      frame.focus({preventScroll: true});
      sync();
    };
    // A click or the wheel outside the tour: back to the page. Safari leaves the focus
    // in the frame, and only lets go of it once the event is over.
    const release = e => {
      if (e.target === frame || document.activeElement !== frame) return;
      setTimeout(() => {
        frame.blur();
        sync();
      }, 0);
    };
    window.addEventListener('blur', later);
    window.addEventListener('focus', later);
    document.addEventListener('focusin', later);
    document.addEventListener('wheel', release, {passive: true});
    document.addEventListener('pointerdown', release);
    frame.addEventListener('load', take);
    take();
    return () => {
      window.removeEventListener('blur', later);
      window.removeEventListener('focus', later);
      document.removeEventListener('focusin', later);
      document.removeEventListener('wheel', release);
      document.removeEventListener('pointerdown', release);
      frame.removeEventListener('load', take);
      onActive(false);
    };
  }, [onActive]);
  return (
    <iframe ref={ref} className={styles.frame} src={tour.url} title={title} allow="autoplay; fullscreen" allowFullScreen />
  );
}

/**
 * Live-streamed 3D tour. Every open player holds a paid streaming slot, so it is
 * created only by a click; unmounting it (closing the ad) disconnects the stream.
 */
export default function StreamTour({tour, title, onStart, onActive}) {
  const [started, setStarted] = useState(false);
  if (started) return <Player tour={tour} title={title} onActive={onActive} />;
  const start = () => {
    onStart?.();
    setStarted(true);
  };
  return (
    <button type="button" className={styles.frame} onClick={start} aria-label={`התחלת ${title}`}>
      <img src={tour.cover} alt="" draggable="false" loading="lazy" />
      <span className={styles.start}>
        <svg width="16" height="18" viewBox="0 0 16 18" aria-hidden><path d="M1 1l14 8-14 8z" /></svg>
        התחלת הסיור
      </span>
    </button>
  );
}
