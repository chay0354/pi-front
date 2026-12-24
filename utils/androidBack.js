import {useEffect, useRef} from 'react';

/**
 * Android's Back button for panels drawn inside a screen (plain Views, which
 * have no onRequestClose like Modal). App.js asks here first, so Back closes
 * the open panel instead of leaving the whole screen.
 */
const handlers = [];

export function useAndroidBack(active, onBack) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  useEffect(() => {
    if (!active) return undefined;
    const handler = () => onBackRef.current?.();
    handlers.push(handler);
    return () => {
      const i = handlers.indexOf(handler);
      if (i >= 0) handlers.splice(i, 1);
    };
  }, [active]);
}

/** Closes the last opened panel. Returns false when there is none. */
export function closeTopAndroidPanel() {
  const handler = handlers[handlers.length - 1];
  if (!handler) return false;
  handler();
  return true;
}
