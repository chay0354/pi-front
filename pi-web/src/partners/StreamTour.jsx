import {useState} from 'react';
import styles from './StreamTour.module.css';

/**
 * Live-streamed 3D tour. Every open player holds a paid streaming slot, so it is
 * created only by a click; unmounting it (closing the ad) disconnects the stream.
 */
export default function StreamTour({tour, title, onStart}) {
  const [started, setStarted] = useState(false);
  if (started) {
    return (
      <iframe
        className={styles.frame}
        src={tour.url}
        title={title}
        allow="autoplay; fullscreen"
        allowFullScreen
        ref={el => el?.focus({preventScroll: true})}
      />
    );
  }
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
