import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {Platform, StyleSheet, View} from 'react-native';
import {useEventListener} from 'expo';
import {useVideoPlayer, VideoView} from 'expo-video';

/** Without a first frame after this long while playing, try the fallback file. */
const DEFAULT_STALL_MS = 8000;
/** How often a playing video checks that its clock is moving. */
const LIVENESS_CHECK_MS = 1500;

function sizeFromTrack(track) {
  const w = Number(track?.size?.width) || 0;
  const h = Number(track?.size?.height) || 0;
  return w > 0 && h > 0 ? {width: w, height: h} : null;
}

/**
 * iOS/Android video on expo-video (AVPlayer / ExoPlayer). Plays Mux HLS
 * properly on iOS 26, which expo-av did not. When the main source errors or
 * shows no frame within `stallMs`, it switches once to `fallbackUri` (the raw
 * uploaded file). Native only: web keeps its own <video> element.
 *
 * Imperative handle: play(), pause(), seekTo(fraction), nudge().
 */
const NativeStreamVideo = React.forwardRef(function NativeStreamVideo(
  {
    uri,
    fallbackUri = null,
    playing = false,
    muted = false,
    loop = true,
    contentFit = 'contain',
    style,
    stallMs = DEFAULT_STALL_MS,
    progressIntervalSec = 0.25,
    onFirstFrame,
    onVideoSize,
    onProgress,
    onEnd,
    onFailed,
  },
  ref,
) {
  const [useFallback, setUseFallback] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);
  // Bumped to give the player a fresh native surface (iOS can leave a frozen
  // picture after the screen was hidden or another player was released).
  const [surfaceKey, setSurfaceKey] = useState(0);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const endedRef = useRef(false);
  const hasFrameRef = useRef(false);
  const failedRef = useRef(false);
  const sizeSentRef = useRef(false);

  const cbRef = useRef({});
  cbRef.current = {onFirstFrame, onVideoSize, onProgress, onEnd, onFailed};

  useEffect(() => {
    setUseFallback(false);
    failedRef.current = false;
  }, [uri, fallbackUri]);

  const fallback =
    fallbackUri && String(fallbackUri) !== String(uri || '')
      ? String(fallbackUri)
      : null;
  const activeUri = useFallback && fallback ? fallback : uri ? String(uri) : null;

  const player = useVideoPlayer(activeUri ? {uri: activeUri} : null, p => {
    p.loop = loop;
    p.muted = muted;
    p.volume = muted ? 0 : 1;
    p.timeUpdateEventInterval = progressIntervalSec;
    // Don't stop other apps' audio (music) for a muted feed preview.
    p.audioMixingMode = muted ? 'mixWithOthers' : 'auto';
  });

  useEffect(() => {
    hasFrameRef.current = false;
    endedRef.current = false;
    sizeSentRef.current = false;
    setHasFrame(false);
  }, [activeUri]);

  const switchToFallbackOrFail = useCallback(() => {
    if (failedRef.current) return;
    if (fallback && !useFallback) {
      setUseFallback(true);
      return;
    }
    failedRef.current = true;
    cbRef.current.onFailed?.();
  }, [fallback, useFallback]);

  // HLS manifests list the displayed size. A raw .mov/.mp4 track reports its
  // stored size without the rotation (portrait phone clips come out
  // landscape), so for raw files the size is not reported at all.
  const sizeIsReliable = /\.m3u8|stream\.mux\.com/i.test(activeUri || '');

  const reportSize = useCallback(track => {
    if (sizeSentRef.current || !sizeIsReliable) return;
    const size = sizeFromTrack(track);
    if (!size) return;
    sizeSentRef.current = true;
    cbRef.current.onVideoSize?.(size);
  }, [sizeIsReliable]);

  useEffect(() => {
    if (!player) return;
    player.loop = loop;
  }, [player, loop]);

  useEffect(() => {
    if (!player) return;
    try {
      player.muted = muted;
      player.volume = muted ? 0 : 1;
      player.audioMixingMode = muted ? 'mixWithOthers' : 'auto';
    } catch (_) {}
  }, [player, muted]);

  useEffect(() => {
    if (!player) return;
    try {
      if (playing) player.play();
      else player.pause();
    } catch (_) {}
  }, [player, playing]);

  // Stall watchdog: playing but no picture yet.
  useEffect(() => {
    if (!playing || hasFrame || !activeUri) return undefined;
    const t = setTimeout(() => {
      if (!hasFrameRef.current) switchToFallbackOrFail();
    }, stallMs);
    return () => clearTimeout(t);
  }, [playing, hasFrame, activeUri, stallMs, switchToFallbackOrFail]);

  useEventListener(player, 'statusChange', ({status}) => {
    if (status === 'error') {
      switchToFallbackOrFail();
      return;
    }
    if (status === 'readyToPlay') {
      reportSize(player.videoTrack);
      if (playing && !player.playing) {
        try {
          player.play();
        } catch (_) {}
      }
    }
  });

  // iOS pauses an AVPlayer on its own (another player released, audio
  // session change, screen hidden). If we still want it playing, resume it.
  useEventListener(player, 'playingChange', ({isPlaying}) => {
    if (isPlaying) {
      endedRef.current = false;
      return;
    }
    if (!playingRef.current || endedRef.current) return;
    setTimeout(() => {
      if (!playingRef.current || endedRef.current) return;
      try {
        // Reading a player that was released meanwhile throws too.
        if (!player || player.playing || player.status === 'error') return;
        player.play();
      } catch (_) {}
    }, 250);
  });

  // Liveness: playing, picture shown, but the clock stopped. First kick the
  // player; if it is still stuck, give it a fresh native surface.
  useEffect(() => {
    if (!playing || !hasFrame || !player) return undefined;
    let lastTime = -1;
    let strikes = 0;
    const id = setInterval(() => {
      let t = 0;
      try {
        t = Number(player.currentTime) || 0;
      } catch (_) {
        return;
      }
      const status = player.status;
      if (endedRef.current || status === 'loading' || status === 'error') {
        lastTime = t;
        return;
      }
      if (lastTime >= 0 && Math.abs(t - lastTime) < 0.05) {
        strikes += 1;
        try {
          player.currentTime = t;
          player.play();
        } catch (_) {}
        if (strikes >= 2) {
          strikes = 0;
          setSurfaceKey(k => k + 1);
        }
      } else {
        strikes = 0;
      }
      lastTime = t;
    }, LIVENESS_CHECK_MS);
    return () => clearInterval(id);
  }, [player, playing, hasFrame]);

  useEventListener(player, 'sourceLoad', payload => {
    const tracks = payload?.availableVideoTracks || [];
    reportSize(tracks[0]);
  });

  useEventListener(player, 'videoTrackChange', ({videoTrack}) => {
    reportSize(videoTrack);
  });

  useEventListener(player, 'timeUpdate', ({currentTime}) => {
    const duration = Number(player.duration) || 0;
    if (duration > 0) {
      cbRef.current.onProgress?.(
        Math.max(0, Math.min(1, currentTime / duration)),
        duration * 1000,
      );
    }
  });

  useEventListener(player, 'playToEnd', () => {
    if (!loop) endedRef.current = true;
    cbRef.current.onEnd?.();
  });

  const handleFirstFrame = useCallback(() => {
    if (!hasFrameRef.current) {
      hasFrameRef.current = true;
      setHasFrame(true);
    }
    reportSize(player?.videoTrack);
    cbRef.current.onFirstFrame?.();
  }, [player, reportSize]);

  useImperativeHandle(
    ref,
    () => ({
      play: () => {
        try {
          player?.play();
        } catch (_) {}
      },
      pause: () => {
        try {
          player?.pause();
        } catch (_) {}
      },
      seekTo: fraction => {
        const duration = Number(player?.duration) || 0;
        if (!player || !(duration > 0)) return;
        const f = Math.max(0, Math.min(1, Number(fraction) || 0));
        try {
          player.currentTime = f * duration;
        } catch (_) {}
      },
      /** Frozen picture after returning to the screen: kick the decoder. */
      nudge: () => {
        if (!player) return;
        try {
          if (player.status === 'error') {
            switchToFallbackOrFail();
            return;
          }
          player.currentTime = Number(player.currentTime) || 0;
          if (playing) player.play();
        } catch (_) {}
        // Fresh native surface: the old one can keep a frozen picture.
        setSurfaceKey(k => k + 1);
      },
      get hasFrame() {
        return hasFrameRef.current;
      },
    }),
    [player, playing, switchToFallbackOrFail],
  );

  if (!activeUri) return null;

  const isAndroid = Platform.OS === 'android';
  const video = (
    <VideoView
      key={surfaceKey}
      player={player}
      style={isAndroid ? StyleSheet.absoluteFill : style}
      contentFit={contentFit}
      nativeControls={false}
      allowsFullscreen={false}
      allowsPictureInPicture={false}
      onFirstFrameRender={handleFirstFrame}
      pointerEvents="none"
    />
  );
  if (!isAndroid) return video;

  // Android's VideoView ignores `pointerEvents` and keeps every tap for itself,
  // so a button around or behind the video never gets it. A plain View with
  // pointerEvents="none" does let taps through.
  return (
    <View style={style} pointerEvents="none" collapsable={false}>
      {video}
    </View>
  );
});

export default NativeStreamVideo;
