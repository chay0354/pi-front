import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import {IOS_LOOK} from '../utils/platformLook';
import {
  bootFrameLtrStyle,
  getBootFrameSize,
  getBootSplashLogoRect,
  isSameRect,
  setBootFrameSize,
  subscribeBootFrame,
} from '../utils/bootFrame';

const HOLD_BEFORE_MS = 300; // stay at full initial size before moving
const MOVE_MS = 1800; // slow move up + shrink, all together
const TARGET_WAIT_MS = 250; // brief wait for Home's real logo measurement

/** Must stay in sync with `styles.logo` / menu in Home.js. */
export const HOME_HEADER_LOGO = {
  // ~10% bigger than the 130x122 Figma size (owner asked for "a tiny bit
  // bigger"); grows mostly upward so the carousel below stays put.
  // iOS only; Android keeps its Home layout unchanged (owner's request).
  width: IOS_LOOK ? 143 : 130,
  height: IOS_LOOK ? 134 : 122,
  marginTop: IOS_LOOK ? -42 : -36,
  menuMarginTop: 20,
  menuHeight: 20,
};

/** Deterministic header-logo rect (avoids measureInWindow through 3D flip). */
export function getHomeHeaderLogoRect(screenWidth, insetsTop, scale = 1) {
  const y =
    (Number(insetsTop) || 0) +
    (HOME_HEADER_LOGO.menuMarginTop +
      HOME_HEADER_LOGO.menuHeight +
      HOME_HEADER_LOGO.marginTop) *
      scale;
  return {
    x: (screenWidth - HOME_HEADER_LOGO.width * scale) / 2,
    y,
    width: HOME_HEADER_LOGO.width * scale,
    height: HOME_HEADER_LOGO.height * scale,
  };
}

/**
 * Brief intro modal shown on Home — same logo as the header (`homeLogo.png`).
 * The logo holds large, then moves + shrinks to the header logo rect and
 * stays fully opaque. Home keeps its real logo hidden until this lands,
 * then we hand off so it feels like one continuous logo.
 */
export default function HomeIntroModal({
  visible,
  targetLayout,
  insetsTop = 0,
  /** Home drawn smaller in a short browser window (utils/homeFit). */
  homeScale = 1,
  onShown,
  onHidden,
  onIntroMoveStart,
  onFirstPaint,
}) {
  const {width: screenWidth, height: screenHeight} = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  // Same measured box BootSplashFrame drew into — never the window, which on
  // Android is taller than the React root by the nav-bar padding and would
  // place this logo well away from the one already on screen.
  const [frame, setFrame] = useState(
    () => getBootFrameSize() || {width: screenWidth, height: screenHeight},
  );
  const progress = useRef(new Animated.Value(0)).current;
  // Target is frozen once the animation starts — if targetLayout changed
  // interpolation ranges mid-flight, the already-running progress value
  // would suddenly map to a different position/scale, looking like a jump.
  const [resolvedTarget, setResolvedTarget] = useState(null);
  const paintedRef = useRef(false);
  const holdElapsedRef = useRef(false);
  const moveStartedRef = useRef(false);
  const tryStartMoveRef = useRef(() => {});
  const onFirstPaintRef = useRef(onFirstPaint);
  onFirstPaintRef.current = onFirstPaint;

  const initialRect = useMemo(
    () => getBootSplashLogoRect(frame.width, frame.height),
    [frame],
  );

  const fallbackTargetRect = useMemo(
    () => getHomeHeaderLogoRect(frame.width, insetsTop, homeScale),
    [frame, insetsTop, homeScale],
  );

  // Always interpolate using *some* target (real once resolved, fallback
  // shape until then) so the transform array's structure never changes
  // between renders — switching it from [] to populated mid-flight was
  // causing React Native's native driver to visibly reset/re-attach the
  // view for a frame, looking like a jump right as the hold ends.
  const effectiveTarget = resolvedTarget || fallbackTargetRect;
  // Depend on the numbers, not the rect objects: a re-render that recomputes
  // an identical rect must not hand the native driver fresh nodes.
  const {x: targetX, y: targetY, width: targetW, height: targetH} =
    effectiveTarget;
  const {x: initialX, y: initialY, width: initialW, height: initialH} =
    initialRect;

  const {translateX, translateY, scaleX, scaleY, backgroundOpacity} = useMemo(() => {
    const scaleToX = targetW / initialW;
    const scaleToY = targetH / initialH;
    const initialCenterX = initialX + initialW / 2;
    const initialCenterY = initialY + initialH / 2;
    const targetCenterX = targetX + targetW / 2;
    const targetCenterY = targetY + targetH / 2;
    return {
      translateX: progress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, targetCenterX - initialCenterX],
      }),
      translateY: progress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, targetCenterY - initialCenterY],
      }),
      // Independent axes so the morph lands exactly on the header rect.
      scaleX: progress.interpolate({
        inputRange: [0, 1],
        outputRange: [1, scaleToX],
      }),
      scaleY: progress.interpolate({
        inputRange: [0, 1],
        outputRange: [1, scaleToY],
      }),
      // The backdrop only fades — never scales. Any movement here reads as
      // the whole screen jumping the instant the logo starts travelling.
      backgroundOpacity: progress.interpolate({
        inputRange: [0, 0.32, 1],
        outputRange: [1, 0, 0],
      }),
    };
  }, [
    progress,
    targetX,
    targetY,
    targetW,
    targetH,
    initialX,
    initialY,
    initialW,
    initialH,
  ]);

  // Always-current layouts, readable from inside timers without a stale
  // closure (the start effect below only depends on `visible` / mount).
  const targetLayoutRef = useRef(targetLayout);
  const computedTargetRef = useRef(fallbackTargetRect);
  const insetsTopRef = useRef(insetsTop);
  const homeScaleRef = useRef(homeScale);
  homeScaleRef.current = homeScale;
  useEffect(() => {
    targetLayoutRef.current = targetLayout;
  }, [targetLayout]);
  useEffect(() => {
    computedTargetRef.current = fallbackTargetRect;
  }, [fallbackTargetRect]);
  useEffect(() => {
    insetsTopRef.current = insetsTop;
  }, [insetsTop]);

  // Follow BootSplashFrame's box while both are on screen. Ignored once the
  // move is running — repositioning the logo mid-flight is a visible jump,
  // and by then it is heading for the header rect anyway.
  useEffect(
    () =>
      subscribeBootFrame(next => {
        if (moveStartedRef.current) return;
        setFrame(prev =>
          prev.width === next.width && prev.height === next.height ? prev : next,
        );
      }),
    [],
  );

  useEffect(() => {
    if (!visible) return undefined;
    setMounted(true);
    // Freeze the header target immediately so interpolation ranges never
    // change at the moment the move starts (that remount looked like a dip).
    setResolvedTarget(computedTargetRef.current);
    progress.setValue(0);
    holdElapsedRef.current = false;
    // Fire immediately (not on completion) so the parent can mark "shown"
    // right away — guarantees the intro can never replay even if this
    // component unmounts mid-animation (e.g. user navigates away from Home).
    onShown?.();

    let holdTimer;
    let waitTimer;
    let handoffFrame1;
    let handoffFrame2;
    let startFrame1;
    let startFrame2;

    const startMove = () => {
      if (moveStartedRef.current) return;
      moveStartedRef.current = true;
      // Do not setState here — rebuilding interpolations + unmounting the
      // boot cover in the same commit is the pre-animation flicker.
      //
      // Drop the boot cover first and give it two frames to paint. This
      // overlay is pixel-identical to it at progress 0, so the swap is
      // invisible; starting the timing first hands over a frame that has
      // already travelled, which is what read as a jump.
      onIntroMoveStart?.();
      startFrame1 = requestAnimationFrame(() => {
        startFrame2 = requestAnimationFrame(() => {
          Animated.timing(progress, {
            toValue: 1,
            duration: MOVE_MS,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }).start(({finished}) => {
            if (!finished) return;
            // Reveal the real header logo first, then drop the overlay after
            // two frames so they share a paint — no gap, no double logo flash.
            onHidden?.();
            handoffFrame1 = requestAnimationFrame(() => {
              handoffFrame2 = requestAnimationFrame(() => {
                setMounted(false);
              });
            });
          });
        });
      });
    };

    const tryStartMove = () => {
      if (!paintedRef.current || !holdElapsedRef.current) return;
      startMove();
    };
    tryStartMoveRef.current = tryStartMove;

    // Hold at full initial size first, then move to a stable target —
    // captured once via resolvedTarget, never updated mid-flight.
    holdTimer = setTimeout(() => {
      holdElapsedRef.current = true;
      if (!targetLayoutRef.current) {
        waitTimer = setTimeout(tryStartMove, TARGET_WAIT_MS);
        return;
      }
      tryStartMove();
    }, HOLD_BEFORE_MS);

    return () => {
      clearTimeout(holdTimer);
      clearTimeout(waitTimer);
      if (handoffFrame1) cancelAnimationFrame(handoffFrame1);
      if (handoffFrame2) cancelAnimationFrame(handoffFrame2);
      if (startFrame1) cancelAnimationFrame(startFrame1);
      if (startFrame2) cancelAnimationFrame(startFrame2);
    };
    // Intentionally run once on mount only, reading `visible`'s value at
    // that moment — NOT reactively on every `visible` change. onShown()
    // above triggers a parent re-render that flips showIntroModal (and thus
    // this `visible` prop) back to false moments after the animation
    // starts; if this effect depended on [visible], that change would tear
    // down and rebuild it, clearing the timers and freezing the animation
    // almost immediately. Once started, the sequence must run to completion
    // regardless of what the prop does afterward.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOverlayLayout = useCallback(event => {
    const {width, height} = event.nativeEvent.layout;
    // BootSplashFrame owns the cached frame; only seed it if it never ran, so
    // the two covers can never end up scaled off different boxes.
    if (!getBootFrameSize()) setBootFrameSize(width, height);
    const measured = getBootFrameSize();
    // Nothing here may run once the logo is in flight: rebuilding the start
    // rect or the interpolation ranges mid-move is exactly the jump we are
    // trying to remove.
    if (measured && !moveStartedRef.current) {
      setFrame(prev =>
        prev.width === measured.width && prev.height === measured.height
          ? prev
          : measured,
      );
      // Re-freeze the header target now the frame and insets have settled.
      const target = getHomeHeaderLogoRect(
        measured.width,
        insetsTopRef.current,
        homeScaleRef.current,
      );
      computedTargetRef.current = target;
      setResolvedTarget(prev => (isSameRect(prev, target) ? prev : target));
    }
    if (paintedRef.current) return;
    paintedRef.current = true;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        onFirstPaintRef.current?.();
        tryStartMoveRef.current();
      });
    });
  }, []);

  if (!mounted) return null;

  return (
    <View
      style={[styles.overlayRoot, bootFrameLtrStyle]}
      pointerEvents="auto"
      onLayout={handleOverlayLayout}
      collapsable={false}>
      <Animated.View style={styles.root}>
        {/* Solid backdrop fades too — without this, the root's own opaque
            color stays visible after the image fades out, covering Home. */}
        <Animated.View
          style={[styles.backdrop, {opacity: backgroundOpacity}]}
          pointerEvents="none"
        />
        <Animated.Image
          source={require('../assets/splashBack.png')}
          style={[styles.backgroundImage, {opacity: backgroundOpacity}]}
          resizeMode="cover"
          fadeDuration={0}
        />
        {/* Logo stays fully opaque — it IS the header logo until handoff. */}
        <Animated.View
          pointerEvents="none"
          collapsable={false}
          style={[
            styles.logoWrap,
            {
              left: initialRect.x,
              top: initialRect.y,
              width: initialRect.width,
              height: initialRect.height,
              transform: [{translateX}, {translateY}, {scaleX}, {scaleY}],
            },
          ]}>
          <Image
            source={require('../assets/homeLogo.png')}
            style={styles.logoImage}
            resizeMode="contain"
            fadeDuration={0}
          />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  /**
   * No background colour here on purpose: this root is never animated, so an
   * opaque fill would hide Home for the whole move instead of only until
   * `backdrop` finishes fading.
   */
  overlayRoot: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
    elevation: 9999,
    overflow: 'hidden',
  },
  root: {
    flex: 1,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#1e1d27',
  },
  backgroundImage: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: '100%',
    height: '100%',
  },
  logoWrap: {
    position: 'absolute',
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
});
