import React, {forwardRef, useLayoutEffect, useRef} from 'react';
import {returnWebVideo, takeWebVideo} from '../utils/webVideoPlay';

const EVENTS = [
  'loadedmetadata',
  'loadeddata',
  'canplay',
  'playing',
  'timeupdate',
  'ended',
  'resize',
  'error',
];
const handlerName = {
  loadedmetadata: 'onLoadedMetadata',
  loadeddata: 'onLoadedData',
  canplay: 'onCanPlay',
  playing: 'onPlaying',
  timeupdate: 'onTimeUpdate',
  ended: 'onEnded',
  resize: 'onResize',
  error: 'onError',
};

const setRef = (ref, value) => {
  if (typeof ref === 'function') ref(value);
  else if (ref) ref.current = value;
};

/**
 * Website only: like <video>, on an element that is shared between clips so it
 * keeps the browser's permission to play sound (utils/webVideoPlay.js).
 */
const WebVideo = forwardRef(function WebVideo(props, ref) {
  const {src, style, loop, muted, poster, preload = 'auto'} = props;
  const holder = useRef(null);
  const video = useRef(null);
  const live = useRef(props);
  live.current = props;

  useLayoutEffect(() => {
    const el = takeWebVideo();
    video.current = el;
    const stop = EVENTS.map(name => {
      const handle = event => {
        // Emptying the element for the next clip is not an error of this one.
        if (name === 'error' && !el.getAttribute('src')) return;
        live.current[handlerName[name]]?.(event);
      };
      el.addEventListener(name, handle);
      return () => el.removeEventListener(name, handle);
    });
    holder.current.appendChild(el);
    setRef(ref, el);
    return () => {
      stop.forEach(off => off());
      setRef(ref, null);
      video.current = null;
      returnWebVideo(el);
    };
  }, []);

  useLayoutEffect(() => {
    video.current.loop = !!loop;
    video.current.preload = preload;
    if (poster) video.current.poster = poster;
    else video.current.removeAttribute('poster');
  }, [loop, preload, poster]);

  useLayoutEffect(() => {
    if (muted !== undefined) video.current.muted = !!muted;
  }, [muted]);

  useLayoutEffect(() => {
    const el = video.current;
    if (src) {
      if (el.getAttribute('src') !== src) el.src = src;
    } else if (el.getAttribute('src')) {
      el.removeAttribute('src');
      el.load();
    }
  }, [src]);

  useLayoutEffect(() => {
    const el = video.current;
    el.removeAttribute('style');
    Object.entries(style || {}).forEach(([name, value]) => {
      if (value == null) return;
      const unitless = name === 'opacity' || name === 'flexShrink' || name === 'zIndex';
      el.style[name] =
        typeof value === 'number' && !unitless ? `${value}px` : String(value);
    });
  });

  return <div ref={holder} style={{display: 'contents'}} />;
});

export default WebVideo;
