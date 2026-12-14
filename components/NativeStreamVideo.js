import React, {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {useEventListener} from 'expo';
import {useVideoPlayer, VideoView} from 'expo-video';

/** Without a first frame after this long while playing, try the fallback file. */
const DEFAULT_STALL_MS = 8000;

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
      },
      get hasFrame() {
        return hasFrameRef.current;
      },
    }),
    [player, playing, switchToFallbackOrFail],
  );

  if (!activeUri) return null;

  return (
    <VideoView
      player={player}
      style={style}
      contentFit={contentFit}
      nativeControls={false}
      allowsFullscreen={false}
      allowsPictureInPicture={false}
      onFirstFrameRender={handleFirstFrame}
      pointerEvents="none"
    />
  );
});

export default NativeStreamVideo;
