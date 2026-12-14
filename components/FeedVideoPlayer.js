import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {View, Platform, StyleSheet, ActivityIndicator} from 'react-native';
import {Video, ResizeMode} from 'expo-av';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {
  fitWidthMediaLayout,
  normalizeNaturalSize,
} from '../utils/fitWidthMedia';
import {forceLtrStyle} from '../utils/rtlLayout';
import NativeStreamVideo from './NativeStreamVideo';

/** After a load error, wait before allowing another attempt for this uri. */
const ERROR_RETRY_MS = 15000;
const failedUris = new Map();

function uriRecentlyFailed(uri) {
  const at = failedUris.get(uri);
  return typeof at === 'number' && Date.now() - at < ERROR_RETRY_MS;
}

/**
 * TikTok feed video — Mux HLS (resolution-capped).
 *
 * `fitWidth` (listing ads): full container width, letterbox top/bottom — never
 * crop left/right. Default letterboxes feed posts (`contain`) so uploads are
 * never cropped on iOS/Android.
 *
 * While the first frame is decoding, show a gold loading spinner on black —
 * never the poster/thumbnail image (avoids a flash of still image before play).
 *
 * `prewarm` mounts the player paused+muted: ExoPlayer buffers and decodes the
 * first frame while offscreen, so by the time the user swipes in, the frame
 * is already decoded and playback is instant. TikTokFeedScreen keeps this
 * component mounted for currentIndex ±1 continuously (no settle-delay gate),
 * so the neighbor never loses its decoded state while the user is scrolling —
 * only 3 real players ever exist at once (A07-safe decoder budget).
 */
const FeedVideoPlayerWeb = React.forwardRef(function FeedVideoPlayerWeb(
  {
    uri,
    isActive = false,
    prewarm = false,
    style,
    /** Kept for call-site compat; poster is never shown while waiting for video. */
    posterUri: _posterUri = '',
    children = null,
    /** Listing ads: edge-to-edge sides, letterbox top/bottom. Posts: contain. */
    fitWidth = false,
    /**
     * When set, overrides feed mute behavior (`!isActive`).
     * Home feature card uses this so mute stays under user control.
     */
    muted,
    onProgressChange,
    onPlaybackComplete,
  },
  ref,
) {
  const videoRef = useRef(null);
  const webVideoRef = useRef(null);
  const isActiveRef = useRef(isActive);
  /** Bumps when leaving active — invalidates in-flight playNow chains. */
  const playGenerationRef = useRef(0);
  const shouldPlayRef = useRef(false);
  const playLockRef = useRef(false);
  const playAgainRef = useRef(false);
  const playAgainTimerRef = useRef(null);
  const lastPlayAttemptRef = useRef(0);
  const hasFrameRef = useRef(false);
  const userPausedRef = useRef(false);
  const sizedRef = useRef(false);
  const naturalSizeRef = useRef(null);
  const lastProgressRef = useRef(0);
  const durationMsRef = useRef(0);
  const lastCompleteAtRef = useRef(0);
  const onPlaybackCompleteRef = useRef(onPlaybackComplete);
  onPlaybackCompleteRef.current = onPlaybackComplete;
  const [hasFrame, setHasFrame] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [failed, setFailed] = useState(() => uriRecentlyFailed(uri));
  const [containerWidth, setContainerWidth] = useState(0);
  const [videoLayout, setVideoLayout] = useState(null);

  const shouldPlay = isActive && !failed && !userPaused;
  const shouldLoad = (isActive || prewarm) && !failed;
  const isAudible = muted === undefined ? isActive : !muted;

  isActiveRef.current = isActive;
  shouldPlayRef.current = shouldPlay;

  const emitPlaybackComplete = useCallback(() => {
    const now = Date.now();
    if (now - lastCompleteAtRef.current < 800) return;
    lastCompleteAtRef.current = now;
    onPlaybackCompleteRef.current?.();
  }, []);

  const noteProgress = useCallback(
    progress => {
      const p = Math.max(0, Math.min(1, Number(progress) || 0));
      if (lastProgressRef.current > 0.82 && p < 0.2) {
        emitPlaybackComplete();
      }
      lastProgressRef.current = p;
      onProgressChange?.(p, durationMsRef.current);
    },
    [emitPlaybackComplete, onProgressChange],
  );

  useEffect(() => {
    userPausedRef.current = userPaused;
  }, [userPaused]);

  useEffect(() => {
    if (!isActive) {
      userPausedRef.current = false;
      setUserPaused(false);
    }
  }, [isActive]);

  useEffect(() => {
    hasFrameRef.current = false;
    setHasFrame(false);
    setFailed(uriRecentlyFailed(uri));
    sizedRef.current = false;
    naturalSizeRef.current = null;
    setVideoLayout(null);
    lastProgressRef.current = 0;
    durationMsRef.current = 0;
    lastCompleteAtRef.current = 0;
    onProgressChange?.(0, 0);
  }, [uri, onProgressChange]);

  useEffect(() => {
    if (!fitWidth) {
      setVideoLayout(null);
      return;
    }
    sizedRef.current = false;
    setVideoLayout(null);
  }, [fitWidth, containerWidth, uri]);

  const trySizeVideo = useCallback(() => {
    if (!fitWidth) return;
    const ns = naturalSizeRef.current;
    if (!ns || containerWidth <= 0 || sizedRef.current) return;
    const layout = fitWidthMediaLayout(containerWidth, ns.width, ns.height);
    if (!layout) return;
    sizedRef.current = true;
    setVideoLayout(layout);
  }, [fitWidth, containerWidth]);

  const noteNaturalSize = useCallback(
    (nw, nh, orientation) => {
      if (!fitWidth) return;
      const normalized = normalizeNaturalSize({
        width: nw,
        height: nh,
        orientation,
      });
      if (!normalized) return;
      naturalSizeRef.current = normalized;
      trySizeVideo();
    },
    [fitWidth, trySizeVideo],
  );

  useEffect(() => {
    trySizeVideo();
  }, [trySizeVideo]);

  const toggleUserPause = useCallback(() => {
    if (!isActiveRef.current || failed) return;
    setUserPaused(prev => {
      const next = !prev;
      userPausedRef.current = next;
      return next;
    });
  }, [failed]);

  const markFrameReady = useCallback(() => {
    if (hasFrameRef.current) return;
    hasFrameRef.current = true;
    setHasFrame(true);
  }, []);

  const playNow = useCallback(async () => {
    if (!shouldPlayRef.current || !isActiveRef.current || userPausedRef.current) {
      return;
    }
    const now = Date.now();
    if (playLockRef.current || now - lastPlayAttemptRef.current < 400) {
      // A pause from the ad screen can land after we already returned.
      // Don't drop that resume — run it as soon as the lock window ends.
      playAgainRef.current = true;
      if (!playLockRef.current && !playAgainTimerRef.current) {
        const wait = Math.max(0, 400 - (now - lastPlayAttemptRef.current));
        playAgainTimerRef.current = setTimeout(() => {
          playAgainTimerRef.current = null;
          if (!playAgainRef.current) return;
          playAgainRef.current = false;
          lastPlayAttemptRef.current = 0;
          playNow();
        }, wait);
      }
      return;
    }
    if (playAgainTimerRef.current) {
      clearTimeout(playAgainTimerRef.current);
      playAgainTimerRef.current = null;
    }
    lastPlayAttemptRef.current = now;
    playLockRef.current = true;
    playAgainRef.current = false;
    const generation = playGenerationRef.current;
    try {
      if (Platform.OS === 'web') {
        const el = webVideoRef.current;
        if (!el || generation !== playGenerationRef.current) return;
        if (!el.getAttribute?.('src') && uri) el.src = uri;
        el.muted = muted === undefined ? false : !!muted;
        const play = el.play?.();
        if (play && typeof play.catch === 'function') play.catch(() => {});
        return;
      }
      const player = videoRef.current;
      if (!player || generation !== playGenerationRef.current) return;
      try {
        const audible = muted === undefined ? true : !muted;
        if (generation !== playGenerationRef.current || !shouldPlayRef.current) return;
        await player.setIsMutedAsync(!audible);
        if (generation !== playGenerationRef.current || !shouldPlayRef.current) {
          if (!shouldPlayRef.current) {
            await player.setIsMutedAsync(true);
            await player.setVolumeAsync(0);
            await player.pauseAsync?.();
          }
          return;
        }
        await player.setVolumeAsync(audible ? 1.0 : 0);
        if (generation !== playGenerationRef.current || !shouldPlayRef.current) {
          if (!shouldPlayRef.current) {
            await player.setIsMutedAsync(true);
            await player.setVolumeAsync(0);
            await player.pauseAsync?.();
          }
          return;
        }
        await player.playAsync();
        if (generation !== playGenerationRef.current || !shouldPlayRef.current) {
          if (!shouldPlayRef.current) {
            await player.setIsMutedAsync(true);
            await player.setVolumeAsync(0);
            await player.pauseAsync?.();
          }
        }
      } catch (_) {}
    } finally {
      playLockRef.current = false;
      if (
        playAgainRef.current &&
        shouldPlayRef.current &&
        isActiveRef.current &&
        !userPausedRef.current &&
        generation === playGenerationRef.current
      ) {
        playAgainRef.current = false;
        lastPlayAttemptRef.current = 0;
        playNow();
      }
    }
  }, [muted, uri]);

  const pauseNow = useCallback(async () => {
    const generation = playGenerationRef.current;
    try {
      if (Platform.OS === 'web') {
        const el = webVideoRef.current;
        if (!el || shouldPlayRef.current) return;
        el.pause?.();
        el.muted = true;
        return;
      }
      const player = videoRef.current;
      if (!player) return;
      // Mute first so audio cannot leak if pause races with a play restart
      // (e.g. feed stays mounted under the profile screen).
      await player.setIsMutedAsync?.(true);
      await player.setVolumeAsync?.(0);
      // Coming back from the ad can happen while this pause is still in flight.
      // A late pauseAsync would freeze the clip the user just returned to.
      if (shouldPlayRef.current || generation !== playGenerationRef.current) return;
      await player.pauseAsync?.();
      if (shouldPlayRef.current && generation === playGenerationRef.current) {
        playNow();
      }
    } catch (_) {}
  }, [playNow]);

  const stopNow = useCallback(async () => {
    const generation = playGenerationRef.current;
    try {
      if (Platform.OS === 'web') {
        const el = webVideoRef.current;
        if (!el || shouldPlayRef.current) return;
        el.pause?.();
        el.muted = true;
        return;
      }
      const player = videoRef.current;
      if (!player) return;
      await player.setIsMutedAsync?.(true);
      await player.setVolumeAsync?.(0);
      if (shouldPlayRef.current || generation !== playGenerationRef.current) return;
      await player.pauseAsync?.();
      // Keep the player loaded. unloadAsync finished after the user returned
      // from the ad and left playAsync with nothing to play, so the video stuck.
      if (shouldPlayRef.current && generation === playGenerationRef.current) {
        playNow();
      }
    } catch (_) {}
  }, [playNow]);

  /**
   * Back on the feed (e.g. from a user profile): make sure the active clip really
   * runs. If the native player was unloaded, load it again; if it reports playing
   * but the position does not move (frozen picture), nudge the decoder.
   */
  const revive = useCallback(async () => {
    if (Platform.OS === 'web') {
      playNow();
      return;
    }
    if (!shouldPlayRef.current || !isActiveRef.current || userPausedRef.current) return;
    const player = videoRef.current;
    if (!player || !uri) return;
    const audible = muted === undefined ? true : !muted;
    try {
      const first = await player.getStatusAsync();
      if (!shouldPlayRef.current) return;
      if (!first?.isLoaded) {
        await player.loadAsync(
          {uri},
          {shouldPlay: true, isLooping: true, isMuted: !audible, volume: audible ? 1 : 0},
          false,
        );
        return;
      }
      if (!first.isPlaying) {
        lastPlayAttemptRef.current = 0;
        await player.setIsMutedAsync(!audible);
        await player.setVolumeAsync(audible ? 1 : 0);
        await player.playAsync();
      }
      await new Promise(resolve => setTimeout(resolve, 700));
      if (!shouldPlayRef.current || !isActiveRef.current) return;
      const second = await player.getStatusAsync();
      if (
        second?.isLoaded &&
        !second.isBuffering &&
        second.positionMillis === first.positionMillis
      ) {
        await player.setPositionAsync(second.positionMillis + 1);
        await player.playAsync();
      }
    } catch (_) {}
  }, [muted, uri, playNow]);

  // Mute/pause before paint when leaving the active page (profile covers feed).
  useLayoutEffect(() => {
    if (isActive) return;
    playGenerationRef.current += 1;
    pauseNow();
  }, [isActive, pauseNow]);

  // Keep mute in sync with explicit muted prop OR active page (default).
  useEffect(() => {
    const shouldMute = muted !== undefined ? !!muted : !isActive;
    if (Platform.OS === 'web') {
      const el = webVideoRef.current;
      if (el) el.muted = shouldMute;
      return;
    }
    const player = videoRef.current;
    if (!player) return;
    player.setIsMutedAsync(shouldMute).catch(() => {});
    player.setVolumeAsync(shouldMute ? 0 : 1).catch(() => {});
  }, [muted, isActive, uri]);

  // If React unmounts the native player, force unload — otherwise Android can
  // keep ExoPlayer audio after navigating to profile.
  useEffect(() => {
    return () => {
      if (playAgainTimerRef.current) {
        clearTimeout(playAgainTimerRef.current);
        playAgainTimerRef.current = null;
      }
      const el = webVideoRef.current;
      if (el) {
        try {
          el.pause?.();
          el.muted = true;
        } catch (_) {}
      }
      const player = videoRef.current;
      if (!player) return;
      Promise.resolve()
        .then(() => player.setIsMutedAsync?.(true))
        .then(() => player.setVolumeAsync?.(0))
        .then(() => player.pauseAsync?.())
        .then(() => player.unloadAsync?.())
        .catch(() => {});
    };
  }, [uri]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = webVideoRef.current;
    if (!el || !uri) return;
    const onTimeUpdate = () => {
      if (el.duration > 0 && Number.isFinite(el.duration)) {
        durationMsRef.current = el.duration * 1000;
        noteProgress(el.currentTime / el.duration);
      }
    };
    const onEnded = () => emitPlaybackComplete();
    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('ended', onEnded);
    return () => {
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('ended', onEnded);
    };
  }, [uri, noteProgress, emitPlaybackComplete]);

  /** Jump to a fraction (0..1) of the clip — used by the feed progress bar scrubber. */
  const seekTo = useCallback(async fraction => {
    const f = Math.max(0, Math.min(1, Number(fraction) || 0));
    // A backward seek must not look like a loop wrap to noteProgress.
    lastProgressRef.current = f;
    try {
      if (Platform.OS === 'web') {
        const el = webVideoRef.current;
        if (el && el.duration > 0 && Number.isFinite(el.duration)) {
          el.currentTime = f * el.duration;
        }
        return;
      }
      const player = videoRef.current;
      const duration = durationMsRef.current;
      if (!player || !(duration > 0)) return;
      await player.setPositionAsync(Math.round(f * duration), {
        toleranceMillisBefore: 100,
        toleranceMillisAfter: 100,
      });
    } catch (_) {}
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      play: playNow,
      pause: pauseNow,
      stop: stopNow,
      revive,
      togglePause: toggleUserPause,
      seekTo,
    }),
    [playNow, pauseNow, stopNow, revive, toggleUserPause, seekTo],
  );

  useEffect(() => {
    if (shouldPlay) {
      playNow();
    } else {
      pauseNow();
    }
  }, [shouldPlay, uri, playNow, pauseNow]);

  const handleReadyForDisplay = useCallback(
    event => {
      if (fitWidth) {
        const ns = event?.naturalSize;
        if (ns?.width && ns?.height) {
          noteNaturalSize(ns.width, ns.height, ns.orientation);
        }
      }
      markFrameReady();
      if (shouldPlayRef.current) playNow();
    },
    [fitWidth, noteNaturalSize, markFrameReady, playNow],
  );

  const handleLoad = useCallback(
    status => {
      if (fitWidth) {
        const ns = status?.naturalSize;
        if (ns?.width && ns?.height) {
          noteNaturalSize(ns.width, ns.height, ns.orientation);
        }
      }
      if (shouldPlayRef.current) playNow();
    },
    [fitWidth, noteNaturalSize, playNow],
  );

  const handleError = useCallback(() => {
    failedUris.set(uri, Date.now());
    setFailed(true);
    videoRef.current?.unloadAsync?.().catch(() => {});
  }, [uri]);

  const onContainerLayout = useCallback(
    e => {
      if (!fitWidth) return;
      const w = e?.nativeEvent?.layout?.width;
      if (w > 0 && Math.abs(w - containerWidth) > 0.5) {
        setContainerWidth(w);
      }
    },
    [fitWidth, containerWidth],
  );

  const sized = fitWidth && videoLayout != null;
  const showLoading = !failed && !hasFrame;

  const loadingLayer = showLoading ? (
    <View style={styles.loadingOverlay} pointerEvents="none">
      <ActivityIndicator size="large" color="#FFC40A" />
    </View>
  ) : null;

  // Post text overlays stay above the loader / video.
  // forceLtr: nx from measureInWindow is physical-left; RTL must not mirror it.
  const overlayLayer = children ? (
    <View
      style={[styles.overlaySlot, forceLtrStyle]}
      pointerEvents="box-none"
      collapsable={false}>
      {children}
    </View>
  ) : null;

  const playHintLayer =
    userPaused && isActive ? (
      <View style={styles.playHintOverlay} pointerEvents="none">
        <MaterialCommunityIcons
          name="play"
          size={58}
          color="rgba(255,255,255,0.38)"
          style={styles.playHintIcon}
        />
      </View>
    ) : null;

  if (!uri || !shouldLoad) {
    return (
      <View style={[styles.root, style]} onLayout={onContainerLayout}>
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="large" color="#FFC40A" />
        </View>
        {overlayLayer}
        {playHintLayer}
      </View>
    );
  }

  if (Platform.OS === 'web') {
    return (
      <View style={[styles.root, style]} onLayout={onContainerLayout}>
        {loadingLayer}
        <video
          ref={webVideoRef}
          src={uri}
          style={
            fitWidth
              ? {
                  width: sized ? videoLayout.width : '100%',
                  height: sized ? videoLayout.height : '100%',
                  objectFit: sized ? 'fill' : 'contain',
                  backgroundColor: 'transparent',
                  display: 'block',
                  opacity: hasFrame || sized ? 1 : 0,
                  pointerEvents: 'none',
                }
              : [
                  styles.webVideo,
                  {
                    pointerEvents: 'none',
                    opacity: hasFrame ? 1 : 0,
                  },
                ]
          }
          preload="auto"
          playsInline
          loop
          muted={!isAudible}
          onLoadedMetadata={e => {
            if (fitWidth) {
              const el = e?.target || webVideoRef.current;
              if (el?.videoWidth && el?.videoHeight) {
                noteNaturalSize(el.videoWidth, el.videoHeight);
              }
            }
            if (shouldPlayRef.current) playNow();
          }}
          onLoadedData={() => {
            markFrameReady();
            if (shouldPlayRef.current) playNow();
          }}
          onCanPlay={() => {
            markFrameReady();
            if (shouldPlayRef.current) playNow();
          }}
          onError={handleError}
        />
        {overlayLayer}
        {playHintLayer}
      </View>
    );
  }

  return (
    <View style={[styles.root, style]} onLayout={onContainerLayout}>
      {loadingLayer}
      <Video
        key={String(uri)}
        ref={videoRef}
        pointerEvents="none"
        source={{uri}}
        style={
          fitWidth
            ? [
                sized ? videoLayout : styles.videoFill,
                {opacity: hasFrame || sized ? 1 : 0},
              ]
            : [styles.videoFill, {opacity: hasFrame ? 1 : 0}]
        }
        resizeMode={
          fitWidth
            ? sized
              ? ResizeMode.STRETCH
              : ResizeMode.CONTAIN
            : ResizeMode.CONTAIN
        }
        shouldPlay={shouldPlay}
        isLooping
        isMuted={!isAudible}
        volume={isAudible ? 1.0 : 0}
        useNativeControls={false}
        usePoster={false}
        progressUpdateIntervalMillis={onProgressChange ? 250 : 1000}
        onReadyForDisplay={handleReadyForDisplay}
        onLoad={handleLoad}
        onError={handleError}
        onPlaybackStatusUpdate={status => {
          if (!status?.isLoaded) return;
          if (status.durationMillis > 0) {
            durationMsRef.current = status.durationMillis;
            noteProgress(status.positionMillis / status.durationMillis);
          }
          if (status.didJustFinish) {
            emitPlaybackComplete();
          }
          if (status.isPlaying || status.isBuffering) return;
          if (shouldPlayRef.current && !status.didJustFinish) {
            playNow();
          }
        }}
      />
      {overlayLayer}
      {playHintLayer}
    </View>
  );
});

/**
 * iOS/Android feed player on expo-video: Mux HLS with the raw uploaded file as
 * `fallbackUri` (used when HLS errors or shows no frame). Same props and
 * imperative handle as the web player (play, pause, stop, revive, togglePause,
 * seekTo).
 */
const FeedVideoPlayerNative = React.forwardRef(function FeedVideoPlayerNative(
  {
    uri,
    fallbackUri = null,
    isActive = false,
    prewarm = false,
    style,
    posterUri: _posterUri = '',
    children = null,
    fitWidth = false,
    muted,
    onProgressChange,
    onPlaybackComplete,
  },
  ref,
) {
  const videoRef = useRef(null);
  const isActiveRef = useRef(isActive);
  const lastProgressRef = useRef(0);
  const lastCompleteAtRef = useRef(0);
  const onPlaybackCompleteRef = useRef(onPlaybackComplete);
  onPlaybackCompleteRef.current = onPlaybackComplete;
  const onProgressChangeRef = useRef(onProgressChange);
  onProgressChangeRef.current = onProgressChange;
  const [hasFrame, setHasFrame] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [failed, setFailed] = useState(() => uriRecentlyFailed(uri));
  const [containerSize, setContainerSize] = useState(null);
  const [videoSize, setVideoSize] = useState(null);

  isActiveRef.current = isActive;
  const shouldPlay = isActive && !failed && !userPaused;
  const shouldLoad = (isActive || prewarm) && !failed;
  const isAudible = muted === undefined ? isActive : !muted;

  // Back on screen (feed after a profile, home after another screen): iOS can
  // keep a frozen picture, so kick the player and give it a fresh surface.
  const wasActiveRef = useRef(isActive);
  useEffect(() => {
    const wasActive = wasActiveRef.current;
    wasActiveRef.current = isActive;
    if (!isActive) {
      setUserPaused(false);
      return undefined;
    }
    if (wasActive) return undefined;
    const t = setTimeout(() => {
      if (isActiveRef.current) videoRef.current?.nudge?.();
    }, 450);
    return () => clearTimeout(t);
  }, [isActive]);

  useEffect(() => {
    setHasFrame(false);
    setFailed(uriRecentlyFailed(uri));
    setVideoSize(null);
    lastProgressRef.current = 0;
    lastCompleteAtRef.current = 0;
    onProgressChangeRef.current?.(0, 0);
  }, [uri]);

  const emitPlaybackComplete = useCallback(() => {
    const now = Date.now();
    if (now - lastCompleteAtRef.current < 800) return;
    lastCompleteAtRef.current = now;
    onPlaybackCompleteRef.current?.();
  }, []);

  const handleProgress = useCallback(
    (p, durationMs) => {
      // Looping clips never fire playToEnd on some devices: detect the wrap.
      if (lastProgressRef.current > 0.82 && p < 0.2) emitPlaybackComplete();
      lastProgressRef.current = p;
      onProgressChangeRef.current?.(p, durationMs);
    },
    [emitPlaybackComplete],
  );

  const handleFailed = useCallback(() => {
    failedUris.set(uri, Date.now());
    setFailed(true);
  }, [uri]);

  const toggleUserPause = useCallback(() => {
    if (!isActiveRef.current || failed) return;
    setUserPaused(prev => !prev);
  }, [failed]);

  useImperativeHandle(
    ref,
    () => ({
      play: () => {
        if (shouldPlay) videoRef.current?.play();
      },
      pause: () => {
        if (!shouldPlay) videoRef.current?.pause();
      },
      stop: () => {
        if (!shouldPlay) videoRef.current?.pause();
      },
      revive: () => {
        if (shouldPlay) videoRef.current?.nudge();
      },
      togglePause: toggleUserPause,
      seekTo: fraction => {
        lastProgressRef.current = Math.max(0, Math.min(1, Number(fraction) || 0));
        videoRef.current?.seekTo(fraction);
      },
    }),
    [shouldPlay, toggleUserPause],
  );

  const onContainerLayout = useCallback(e => {
    const w = e?.nativeEvent?.layout?.width;
    const h = e?.nativeEvent?.layout?.height;
    if (!(w > 0 && h > 0)) return;
    setContainerSize(prev =>
      prev && Math.abs(prev.width - w) < 0.5 && Math.abs(prev.height - h) < 0.5
        ? prev
        : {width: w, height: h},
    );
  }, []);

  // fitWidth (listing ads): always full width. A clip taller than the box
  // fills the width and clips top/bottom (cover); a wider one letterboxes
  // top/bottom (contain). Posts always contain.
  let contentFit = 'contain';
  if (fitWidth && videoSize && containerSize) {
    const videoRatio = videoSize.height / videoSize.width;
    const boxRatio = containerSize.height / containerSize.width;
    contentFit = videoRatio > boxRatio ? 'cover' : 'contain';
  }

  const overlayLayer = children ? (
    <View
      style={[styles.overlaySlot, forceLtrStyle]}
      pointerEvents="box-none"
      collapsable={false}>
      {children}
    </View>
  ) : null;

  const playHintLayer =
    userPaused && isActive ? (
      <View style={styles.playHintOverlay} pointerEvents="none">
        <MaterialCommunityIcons
          name="play"
          size={58}
          color="rgba(255,255,255,0.38)"
          style={styles.playHintIcon}
        />
      </View>
    ) : null;

  const showLoading = !failed && (!hasFrame || !uri || !shouldLoad);

  return (
    <View style={[styles.root, style]} onLayout={onContainerLayout}>
      {showLoading ? (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="large" color="#FFC40A" />
        </View>
      ) : null}
      {uri && shouldLoad ? (
        <NativeStreamVideo
          ref={videoRef}
          uri={uri}
          fallbackUri={fallbackUri}
          playing={shouldPlay}
          muted={!isAudible}
          loop
          contentFit={contentFit}
          style={[styles.videoFill, {opacity: hasFrame ? 1 : 0}]}
          progressIntervalSec={onProgressChange ? 0.25 : 1}
          onFirstFrame={() => setHasFrame(true)}
          onVideoSize={setVideoSize}
          onProgress={handleProgress}
          onEnd={emitPlaybackComplete}
          onFailed={handleFailed}
        />
      ) : null}
      {overlayLayer}
      {playHintLayer}
    </View>
  );
});

const FeedVideoPlayerInner =
  Platform.OS === 'web' ? FeedVideoPlayerWeb : FeedVideoPlayerNative;

export const FeedVideoPlayer = React.memo(FeedVideoPlayerInner);

/** Lightweight placeholder for far-offscreen feed pages (no Video mount). */
export function FeedVideoPosterPlaceholder({
  posterUri: _posterUri = '',
  style,
  children = null,
  fitWidth: _fitWidth = false,
}) {
  return (
    <View style={[styles.root, style]}>
      <View style={styles.loadingOverlay} pointerEvents="none">
        <ActivityIndicator size="large" color="#FFC40A" />
      </View>
      {children ? (
        <View
          style={[styles.overlaySlot, forceLtrStyle]}
          pointerEvents="box-none"
          collapsable={false}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000',
  },
  overlaySlot: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 3,
  },
  playHintOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playHintIcon: {
    marginLeft: 4,
    textShadowColor: 'rgba(0,0,0,0.25)',
    textShadowOffset: {width: 0, height: 1},
    textShadowRadius: 3,
  },
  videoFill: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
  },
  webVideo: {
    width: '100%',
    height: '100%',
    objectFit: 'contain',
    backgroundColor: 'transparent',
    display: 'block',
  },
});
