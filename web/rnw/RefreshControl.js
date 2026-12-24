/**
 * Phone website: pull to refresh, as on the iPhone. react-native-web drops
 * onRefresh. The list is the only child; it slides down with the finger.
 */
import React, {useEffect, useRef} from 'react';
import ActivityIndicator from 'react-native-web/dist/exports/ActivityIndicator/index';
import View from 'react-native-web/dist/exports/View/index';

const TRIGGER = 64;
const REST = 56;
/** The further it is pulled, the less it follows. */
const resist = distance => (distance * 0.55 * 260) / (distance * 0.55 + 260);

export default function RefreshControl({
  children,
  enabled = true,
  onRefresh,
  refreshing,
  tintColor,
  progressViewOffset = 0,
  style,
}) {
  const wrap = useRef(null);
  const spinner = useRef(null);
  const live = useRef({});
  live.current = {enabled, onRefresh, refreshing: !!refreshing};

  const move = (offset, animated) => {
    const list = wrap.current?.lastElementChild;
    if (!list || !spinner.current) return;
    const transition = animated ? '0.28s cubic-bezier(0.2, 0.8, 0.3, 1)' : '0s';
    list.style.transition = `transform ${transition}`;
    list.style.transform = offset ? `translateY(${offset}px)` : '';
    spinner.current.style.transition = `opacity ${transition}`;
    spinner.current.style.opacity = String(Math.min(offset / REST, 1));
  };

  useEffect(() => {
    move(refreshing ? REST : 0, true);
  }, [refreshing]);

  useEffect(() => {
    const node = wrap.current;
    let start = null;
    let offset = 0;
    const onStart = event => {
      const list = node.lastElementChild;
      const {enabled: on, refreshing: busy} = live.current;
      start =
        on && !busy && event.touches.length === 1 && list.scrollTop <= 0
          ? {x: event.touches[0].clientX, y: event.touches[0].clientY, on: false}
          : null;
      offset = 0;
    };
    const onMove = event => {
      if (!start) return;
      const dx = event.touches[0].clientX - start.x;
      const dy = event.touches[0].clientY - start.y;
      if (!start.on) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (dy <= 0 || Math.abs(dx) > dy) {
          start = null;
          return;
        }
        start.on = true;
      }
      if (event.cancelable) event.preventDefault();
      offset = resist(Math.max(dy, 0));
      move(offset, false);
    };
    const onEnd = () => {
      if (!start?.on) return;
      start = null;
      if (offset >= TRIGGER && live.current.onRefresh) {
        move(REST, true);
        live.current.onRefresh();
        // A screen that finishes at once never flips `refreshing`.
        setTimeout(() => !live.current.refreshing && move(0, true), 600);
      } else {
        move(0, true);
      }
    };
    node.addEventListener('touchstart', onStart, {passive: true});
    node.addEventListener('touchmove', onMove, {passive: false});
    node.addEventListener('touchend', onEnd);
    node.addEventListener('touchcancel', onEnd);
    return () => {
      node.removeEventListener('touchstart', onStart);
      node.removeEventListener('touchmove', onMove);
      node.removeEventListener('touchend', onEnd);
      node.removeEventListener('touchcancel', onEnd);
    };
  }, []);

  return (
    <View ref={wrap} style={[style, {overflow: 'hidden'}]}>
      <View
        ref={spinner}
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: progressViewOffset,
          left: 0,
          right: 0,
          height: REST,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: 0,
        }}>
        <ActivityIndicator color={tintColor || '#8e8e93'} />
      </View>
      {children}
    </View>
  );
}
