import React, {useEffect, useRef} from 'react';
import {Platform} from 'react-native';
import {
  listenForGoogleCredential,
  preloadAppleSignIn,
  renderGoogleButton,
} from '../utils/webSocialAuth';

/**
 * Phone website only: Google's real button, invisible, over the app's Google
 * picture. Google opens its popup only from its own button. While `enabled` is
 * false (missing name or phone) taps reach the app's button, which explains.
 */
export default function WebGoogleButtonOverlay({enabled, text, onCredential}) {
  const hostRef = useRef(null);
  const handlerRef = useRef(onCredential);
  handlerRef.current = onCredential;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    preloadAppleSignIn().catch(() => {});
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || !enabled) return;
    const host = hostRef.current;
    const box = host?.parentElement?.getBoundingClientRect();
    if (!box) return;
    listenForGoogleCredential(() => handlerRef.current?.());
    renderGoogleButton(host, {text, width: box.width, height: box.height}).catch(
      () => {},
    );
  }, [enabled, text]);

  if (Platform.OS !== 'web' || !enabled) return null;
  return (
    <div
      onClick={event => event.stopPropagation()}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        opacity: 0.001,
      }}>
      <div ref={hostRef} style={{transformOrigin: 'top'}} />
    </div>
  );
}
