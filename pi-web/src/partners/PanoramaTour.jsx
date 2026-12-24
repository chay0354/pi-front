import {useEffect, useRef, useState} from 'react';
import {isReduceMotion} from '../a11y/prefs';
import styles from './PanoramaTour.module.css';

/** 360° tour. The viewer and the first panorama load only when the frame nears the screen. */
export default function PanoramaTour({tour, title}) {
  const frameRef = useRef(null);
  const holderRef = useRef(null);
  const viewerRef = useRef(null);
  const [scene, setScene] = useState(tour.first);
  const [state, setState] = useState('loading');

  useEffect(() => {
    const holder = holderRef.current;
    if (!holder) return undefined;
    let cancelled = false;
    const start = async () => {
      try {
        await Promise.all([import('pannellum'), import('pannellum/build/pannellum.css')]);
        if (cancelled) return;
        const labelOf = id => tour.scenes.find(s => s.id === id)?.label || '';
        const viewer = window.pannellum.viewer(holder, {
          default: {
            firstScene: tour.first,
            sceneFadeDuration: 700,
            autoLoad: true,
            showControls: false,
            // The wheel scrolls the page; zooming is on the + and - buttons.
            mouseZoom: false,
            autoRotate: isReduceMotion() ? 0 : -2,
            autoRotateInactivityDelay: 4000,
          },
          scenes: Object.fromEntries(
            tour.scenes.map(s => [
              s.id,
              {
                type: 'equirectangular',
                panorama: s.image,
                hfov: 100,
                minHfov: 55,
                maxHfov: 115,
                pitch: s.pitch || 0,
                yaw: s.yaw || 0,
                hotSpots: s.hotSpots.map(h => ({
                  pitch: h.pitch,
                  yaw: h.yaw,
                  type: 'scene',
                  sceneId: h.to,
                  cssClass: styles.hotSpot,
                  createTooltipFunc: (el, label) => {
                    const text = document.createElement('span');
                    text.textContent = label;
                    el.append(text);
                  },
                  createTooltipArgs: labelOf(h.to),
                })),
              },
            ]),
          ),
        });
        viewerRef.current = viewer;
        viewer.on('load', () => setState('ready'));
        viewer.on('scenechange', setScene);
        viewer.on('error', () => setState('error'));
      } catch {
        if (!cancelled) setState('error');
      }
    };
    const io = new IntersectionObserver(
      hits => {
        if (!hits.some(hit => hit.isIntersecting)) return;
        io.disconnect();
        start();
      },
      {rootMargin: '300px'},
    );
    io.observe(holder);
    return () => {
      cancelled = true;
      io.disconnect();
      try {
        viewerRef.current?.destroy();
      } catch {
        /* the viewer never finished loading */
      }
      viewerRef.current = null;
    };
  }, [tour]);

  const zoom = by => {
    const viewer = viewerRef.current;
    if (viewer) viewer.setHfov(viewer.getHfov() + by);
  };
  const goTo = id => {
    if (id !== scene) viewerRef.current?.loadScene(id);
  };
  const toggleFullScreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else frameRef.current?.requestFullscreen?.().catch(() => {});
  };

  return (
    <div className={styles.frame} ref={frameRef} role="group" aria-label={title}>
      <div className={styles.holder} ref={holderRef} dir="ltr" />
      {state !== 'ready' ? (
        <p className={styles.status} dir="rtl">
          {state === 'error' ? 'לא הצלחנו לטעון את הסיור' : 'טוען את הסיור…'}
        </p>
      ) : (
        <>
          <span className={styles.hint} dir="rtl">
            גררו כדי להסתכל מסביב
          </span>
          <div className={styles.scenes} dir="rtl">
            {tour.scenes.map(s => (
              <button key={s.id} type="button" className={s.id === scene ? styles.sceneActive : styles.scene} aria-pressed={s.id === scene} onClick={() => goTo(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
          <div className={styles.tools} dir="ltr">
            <button type="button" aria-label="התקרבות" onClick={() => zoom(-15)}>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path d="M12 5v14M5 12h14" /></svg>
            </button>
            <button type="button" aria-label="התרחקות" onClick={() => zoom(15)}>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path d="M5 12h14" /></svg>
            </button>
            <button type="button" aria-label="מסך מלא" onClick={toggleFullScreen}>
              <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
