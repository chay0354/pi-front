import {useCallback, useEffect, useState} from 'react';
import {getAccountLock} from '../api/client';

/**
 * The lock of a business account whose free months ended, or null. Asked when it
 * signs in or opens the site, and on every return to the tab.
 */
export function useAccountLock(currentUser) {
  const [lock, setLock] = useState(null);
  const id = currentUser?.id && currentUser.subscription_type !== 'user' ? currentUser.id : null;

  useEffect(() => {
    setLock(null);
    if (!id) return undefined;
    let cancelled = false;
    const check = async () => {
      try {
        const next = await getAccountLock(id);
        if (!cancelled) setLock(next.locked ? next : null);
      } catch {
        // No connection: keep what we know. The server refuses to publish anyway.
      }
    };
    check();
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [id]);

  const clearLock = useCallback(() => setLock(null), []);
  return [id ? lock : null, clearLock];
}
