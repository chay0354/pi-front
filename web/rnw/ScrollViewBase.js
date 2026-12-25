/**
 * Phone website: horizontal scrolling that behaves like the app's.
 *
 * - In a right-to-left scroller browsers count scrollLeft from 0 down to
 *   negative numbers. Lists and pagers expect an offset that grows from the
 *   first item, so events report the distance and `scroll()` accepts it.
 * - react-native-web never fires onMomentumScrollEnd; galleries use it to pick
 *   the current slide. Fire it once scrolling settles with no finger down.
 * - `scrollEnabled={false}` only keeps the view itself still; a swipe on it
 *   moves the list around it. react-native-web also blocks the touch, so a feed
 *   post with a single photo stopped the whole feed.
 */
import React, {useCallback, useEffect, useRef} from 'react';
import RNWScrollViewBase from 'react-native-web/dist/exports/ScrollView/ScrollViewBase?original';

const SETTLE_MS = 140;

const STILL = {overflowX: 'hidden', overflowY: 'hidden'};

const isRtl = node =>
  !!node && window.getComputedStyle(node).direction === 'rtl';

function patchNode(node) {
  if (!node || node.__piScroll) return;
  node.__piScroll = true;
  const nativeScroll = node.scroll.bind(node);
  node.scroll = (options, y) => {
    if (options && typeof options === 'object') {
      const {left} = options;
      nativeScroll(
        typeof left === 'number' && left > 0 && isRtl(node)
          ? {...options, left: -left}
          : options,
      );
      return;
    }
    nativeScroll(options, y);
  };
}

function withAppOffset(event) {
  const {contentOffset, contentSize, layoutMeasurement} = event.nativeEvent;
  return {
    ...event,
    nativeEvent: {
      contentOffset: {
        x: Math.abs(contentOffset.x),
        y: contentOffset.y,
      },
      contentSize: {width: contentSize.width, height: contentSize.height},
      layoutMeasurement: {
        width: layoutMeasurement.width,
        height: layoutMeasurement.height,
      },
    },
  };
}

const ScrollViewBase = React.forwardRef((props, forwardedRef) => {
  const {onScroll, onMomentumScrollEnd, onTouchStart, onTouchEnd, onTouchCancel, scrollEnabled, style, ...rest} =
    props;
  const touching = useRef(false);
  const timer = useRef(null);
  const lastEvent = useRef(null);
  const momentumEnd = useRef(onMomentumScrollEnd);
  momentumEnd.current = onMomentumScrollEnd;
  const refCallback = useRef(forwardedRef);
  refCallback.current = forwardedRef;

  useEffect(() => () => clearTimeout(timer.current), []);

  const settle = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (touching.current || !lastEvent.current) return;
      const event = lastEvent.current;
      lastEvent.current = null;
      momentumEnd.current?.(event);
    }, SETTLE_MS);
  }, []);

  const setRef = useCallback(node => {
    patchNode(node);
    const ref = refCallback.current;
    if (typeof ref === 'function') ref(node);
    else if (ref) ref.current = node;
  }, []);

  return (
    <RNWScrollViewBase
      {...rest}
      style={scrollEnabled === false ? [style, STILL] : style}
      ref={setRef}
      onTouchStart={event => {
        touching.current = true;
        onTouchStart?.(event);
      }}
      onTouchEnd={event => {
        touching.current = false;
        if (lastEvent.current) settle();
        onTouchEnd?.(event);
      }}
      onTouchCancel={event => {
        touching.current = false;
        if (lastEvent.current) settle();
        onTouchCancel?.(event);
      }}
      onScroll={event => {
        const next = withAppOffset(event);
        lastEvent.current = next;
        onScroll?.(next);
        settle();
      }}
    />
  );
});
ScrollViewBase.displayName = 'ScrollViewBase';

export default ScrollViewBase;
