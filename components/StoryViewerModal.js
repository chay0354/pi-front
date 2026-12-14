import React, {useState, useEffect, useCallback, useRef, useMemo} from 'react';
import {
  Modal,
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ActivityIndicator,
  Dimensions,
  I18nManager,
  Animated,
  PanResponder,
  Easing,
} from 'react-native';
import {
  useSafeAreaFrame,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {Video, ResizeMode} from 'expo-av';
import {LinearGradient} from 'expo-linear-gradient';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {
  ProfileAvatar,
  PROFILE_RING_COLORS,
  PROFILE_RING_LOCATIONS,
} from './index';
import PostTextOverlays from './PostTextOverlays';
import {
  cappedMuxUri,
  muxThumbnailUri,
  resolveStorySlideFallbackUri,
  resolveStorySlideUri,
} from '../utils/videoPlayback';
import {parsePostTextOverlayPayload} from '../utils/postTextOverlay';
import {
  feedBottomBarHeight,
  FEED_OVERLAY_ABOVE_BAR_GAP,
} from '../utils/feedLayout';
import {
  formatOpenHouseOverlayText,
  getOpenHouseDetailsFromListing,
  isOpenHouseListing,
  isSalesImageCompanionListing,
  OPEN_HOUSE_FEED_TAG,
  OPEN_HOUSE_POST_DESCRIPTION,
} from '../utils/constant';
import {flexStart, hebrewTextAlign} from '../utils/rtlLayout';

const STORY_DURATION_MS = 12000;
const MEDIA_READY_TIMEOUT_MS = 600;
/** Story video with no progress this long gets one seek+play nudge. */
const STORY_STALL_NUDGE_MS = 2500;
/** Still no progress: switch to the raw file, or skip the slide. */
const STORY_STALL_GIVE_UP_MS = 7000;
const SCREEN_W = Dimensions.get('window').width;
const SWIPE_COMMIT_FRACTION = 0.25;
const SWIPE_COMMIT_VELOCITY = 0.35;
const STORY_TAP_MOVE_SLOP = 14;
const USER_SWITCH_MS = 280;
const PAGER_RUBBER_BAND = 0.32;
/** Same top bar as TikTokFeedScreen — overlay coords match the feed cell. */
const FEED_TOP_BAR_HEIGHT = 52;
const FEED_OVERLAY_LEFT_PX = 20;
const FEED_SIDEBAR_ZONE_PX = 88;
const FEED_OVERLAY_TEXT_MAX_WIDTH = Math.min(
  366,
  SCREEN_W - FEED_OVERLAY_LEFT_PX - FEED_SIDEBAR_ZONE_PX,
);

/** Web StyleSheet omits `direction`; keep post overlay chips/buttons RTL-aligned. */
const postOverlayRtlDirection =
  Platform.OS === 'web' ? {direction: 'rtl'} : null;

const webTextShadow = (color, offsetW, offsetH, radius) =>
  Platform.select({
    web: {textShadow: `${offsetW}px ${offsetH}px ${radius}px ${color}`},
    default: {
      textShadowColor: color,
      textShadowOffset: {width: offsetW, height: offsetH},
      textShadowRadius: radius,
    },
  });

/** App uses forceRTL — `row` / authored `left` flip. Stories stay Instagram LTR. */
const NATIVE_RTL = Platform.OS !== 'web' && I18nManager.isRTL;
const storyLtrRow = NATIVE_RTL ? 'row-reverse' : 'row';
const storyPagerLtrStyle = Platform.OS === 'web' ? {direction: 'ltr'} : null;

/** Instagram: swipe finger left → next user; finger right → previous user. */
function storyPanDx(dx) {
  return dx;
}

/**
 * forceRTL anchors the pager row to the right edge, so panel 0 sits off-screen
 * left. Offsets are measured from whichever edge the row is anchored to.
 */
function pagerOffsetForIndex(panelIndex, panelCount) {
  return NATIVE_RTL
    ? (panelCount - 1 - panelIndex) * SCREEN_W
    : -panelIndex * SCREEN_W;
}

function pagerOffsetBounds(panelCount) {
  const span = Math.max(0, panelCount - 1) * SCREEN_W;
  return NATIVE_RTL ? {minX: 0, maxX: span} : {minX: -span, maxX: 0};
}

/** Physical-left third = previous slide; rest = next (Instagram, window coords). */
function isStoryTapInPrevZone(gestureState) {
  const x =
    typeof gestureState.pageX === 'number'
      ? gestureState.pageX
      : gestureState.x0;
  return x < SCREEN_W * 0.33;
}

const progressFillAlign = NATIVE_RTL ? 'flex-end' : 'flex-start';

function storyPosterUri(uri) {
  return muxThumbnailUri(uri, {time: 0, width: 720}) || '';
}

function preloadRingImages(ring) {
  if (!ring?.slides?.length) return;
  ring.slides.forEach(slide => {
    const uri = resolveStorySlideUri(slide);
    if (!uri) return;
    if (slide.media_type === 'video') {
      const poster = storyPosterUri(uri);
      if (poster) Image.prefetch(poster).catch(() => {});
      return;
    }
    Image.prefetch(String(uri)).catch(() => {});
  });
  const avatar = ring.profile_image_url;
  if (avatar) Image.prefetch(String(avatar)).catch(() => {});
}

/**
 * Story media: scale to CONTAIN inside the viewport — preserves aspect ratio;
 * letterboxes with black bars when the asset isn't 9:16.
 */
function storyMediaLayout(naturalW, naturalH) {
  const {width: screenW, height: screenH} = Dimensions.get('window');
  const w = Math.max(1, Number(naturalW) || screenW);
  const h = Math.max(1, Number(naturalH) || screenH);
  const scale = Math.min(screenW / w, screenH / h);
  return {
    width: Math.round(w * scale),
    height: Math.round(h * scale),
  };
}

function StorySlideMedia({
  slide,
  isMuted,
  isPaused,
  onReady,
  onMediaLayout,
  onVideoProgress,
  onVideoEnd,
  isActive = true,
}) {
  const webVideoRef = useRef(null);
  const nativeVideoRef = useRef(null);
  const rawUri = resolveStorySlideUri(slide);
  const mainUri =
    slide?.media_type === 'video' ? cappedMuxUri(rawUri) || rawUri : rawUri;
  const fallbackUri = resolveStorySlideFallbackUri(slide);
  // Native only: switch to the raw uploaded file when Mux HLS errors or stalls.
  const [useFallback, setUseFallback] = useState(false);
  const uri = useFallback && fallbackUri ? fallbackUri : mainUri;
  const posterUri =
    slide?.media_type === 'video' ? storyPosterUri(mainUri) : '';
  const [videoLayout, setVideoLayout] = useState(null);
  const [imageLayout, setImageLayout] = useState(null);
  const sizedRef = useRef(false);
  const onReadyRef = useRef(onReady);
  const onMediaLayoutRef = useRef(onMediaLayout);
  const onVideoEndRef = useRef(onVideoEnd);
  const isPausedRef = useRef(isPaused);
  onReadyRef.current = onReady;
  onMediaLayoutRef.current = onMediaLayout;
  onVideoEndRef.current = onVideoEnd;
  isPausedRef.current = isPaused;

  useEffect(() => {
    setUseFallback(false);
  }, [mainUri]);

  useEffect(() => {
    sizedRef.current = false;
    setVideoLayout(null);
    setImageLayout(null);
    onMediaLayoutRef.current?.(null);
  }, [mainUri]);

  const recoverFromBadSource = useCallback(() => {
    if (fallbackUri && !useFallback) {
      setUseFallback(true);
      return;
    }
    // Nothing else to try: move on instead of leaving a frozen story on screen.
    onVideoEndRef.current?.();
  }, [fallbackUri, useFallback]);

  // Native stall watchdog. Story video progress (and moving to the next slide)
  // depends on playback, so a player that never starts left the story frozen.
  // Nudge it once, then fall back to the raw file, then skip the slide.
  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    if (slide?.media_type !== 'video' || isPaused || !isActive || !uri) {
      return undefined;
    }
    let lastPos = -1;
    let stuckSince = Date.now();
    let nudged = false;
    let done = false;
    const id = setInterval(async () => {
      const player = nativeVideoRef.current;
      if (!player || done) return;
      let st = null;
      try {
        st = await player.getStatusAsync();
      } catch {
        st = null;
      }
      if (done) return;
      const pos = st?.isLoaded ? Number(st.positionMillis) || 0 : -1;
      if (pos > 0 && pos !== lastPos) {
        lastPos = pos;
        stuckSince = Date.now();
        nudged = false;
        return;
      }
      const stuckFor = Date.now() - stuckSince;
      if (!nudged && stuckFor > STORY_STALL_NUDGE_MS && st?.isLoaded) {
        nudged = true;
        try {
          await player.setPositionAsync(Math.max(0, pos) + 1);
          await player.playAsync();
        } catch {
          // ignore — the next check decides
        }
        return;
      }
      if (stuckFor > STORY_STALL_GIVE_UP_MS) {
        done = true;
        recoverFromBadSource();
      }
    }, 700);
    return () => {
      done = true;
      clearInterval(id);
    };
  }, [slide?.media_type, isPaused, isActive, uri, recoverFromBadSource]);

  // Off-screen neighbor already sized — tell the panel as soon as it becomes active.
  useEffect(() => {
    if (!isPaused && sizedRef.current) {
      onReadyRef.current?.();
    }
  }, [isPaused]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const el = webVideoRef.current;
    if (!el || slide?.media_type !== 'video') return;
    if (isPaused || !videoLayout) {
      el.pause();
      return;
    }
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
  }, [isPaused, slide?.media_type, uri, videoLayout]);

  const applyNaturalSize = useCallback((nw, nh) => {
    if (sizedRef.current) {
      onReadyRef.current?.();
      return;
    }
    const w = Number(nw) || 0;
    const h = Number(nh) || 0;
    if (w <= 0 || h <= 0) return;
    sizedRef.current = true;
    const layout = storyMediaLayout(w, h);
    setVideoLayout(layout);
    onMediaLayoutRef.current?.(layout);
    // Reveal only after layout is committed — avoids the cover→sized jump.
    requestAnimationFrame(() => {
      onReadyRef.current?.();
    });
  }, []);

  const applyImageNaturalSize = useCallback((nw, nh) => {
    if (sizedRef.current) return;
    const w = Number(nw) || 0;
    const h = Number(nh) || 0;
    if (w <= 0 || h <= 0) return;
    sizedRef.current = true;
    // Full width like story video — short editor captures were ~50% with contain.
    const layout = storyMediaLayout(w, h);
    setImageLayout(layout);
    onMediaLayoutRef.current?.(layout);
    requestAnimationFrame(() => {
      onReadyRef.current?.();
    });
  }, []);

  const applyImageFallbackLayout = useCallback(() => {
    if (sizedRef.current) return;
    sizedRef.current = true;
    const {width: screenW, height: screenH} = Dimensions.get('window');
    const layout = {width: screenW, height: screenH};
    setImageLayout(layout);
    onMediaLayoutRef.current?.(layout);
    requestAnimationFrame(() => {
      onReadyRef.current?.();
    });
  }, []);

  useEffect(() => {
    if (slide?.media_type === 'video' || !uri) return undefined;
    let cancelled = false;
    Image.getSize(
      String(uri),
      (w, h) => {
        if (!cancelled) applyImageNaturalSize(w, h);
      },
      () => {
        if (!cancelled) applyImageFallbackLayout();
      },
    );
    return () => {
      cancelled = true;
    };
  }, [uri, slide?.media_type, applyImageNaturalSize, applyImageFallbackLayout]);

  if (!uri) {
    return (
      <View style={[styles.mediaFullScreen, styles.mediaPlaceholder]}>
        <Text style={styles.placeholderText}>אין מדיה</Text>
      </View>
    );
  }

  if (slide.media_type === 'video') {
    const sized = videoLayout != null;
    if (Platform.OS === 'web') {
      return (
        <View style={styles.mediaVideoClip}>
          <video
            ref={webVideoRef}
            src={String(uri)}
            style={{
              width: sized ? videoLayout.width : '100%',
              height: sized ? videoLayout.height : '100%',
              objectFit: sized ? 'contain' : 'contain',
              backgroundColor: '#000',
              display: 'block',
              opacity: sized ? 1 : 0,
            }}
            autoPlay={!isPaused}
            muted={isMuted}
            loop={!onVideoEnd}
            playsInline
            onTimeUpdate={e => {
              const el = e?.target;
              if (el?.duration > 0) {
                onVideoProgress?.(Math.min(1, el.currentTime / el.duration));
              }
            }}
            onEnded={() => onVideoEnd?.()}
            preload="auto"
            poster={posterUri || undefined}
            onLoadedMetadata={e => {
              const el = e?.target || webVideoRef.current;
              if (el?.videoWidth && el?.videoHeight) {
                applyNaturalSize(el.videoWidth, el.videoHeight);
              }
            }}
          />
        </View>
      );
    }

    // Only the story on screen gets a native player. Neighbor stories show the
    // poster: three HLS players loading at once (plus the feed's) left the
    // visible one frozen on its first frame on iPhone.
    const mountVideo = isActive;
    return (
      <View style={styles.mediaVideoClip}>
        {posterUri && (!sized || !mountVideo) ? (
          <Image
            source={{uri: posterUri}}
            style={styles.mediaFullScreen}
            resizeMode="contain"
            onLoad={() => {
              if (!sizedRef.current || !mountVideo) onReadyRef.current?.();
            }}
          />
        ) : null}
        {mountVideo ? (
          <Video
            ref={nativeVideoRef}
            key={String(uri)}
            source={{uri: String(uri)}}
            // Always full screen + CONTAIN: the native player keeps the aspect
            // ratio. Sizing the view from the first reported size (and hiding it
            // until then) left Mux HLS stories frozen or at half height when that
            // size came late, as 0×0, or from a low first rendition.
            style={styles.mediaFullScreen}
            resizeMode={ResizeMode.CONTAIN}
            shouldPlay={!isPaused}
            isMuted={isMuted}
            useNativeControls={false}
            isLooping={!onVideoEnd}
            progressUpdateIntervalMillis={100}
            onPlaybackStatusUpdate={status => {
              if (!status?.isLoaded) return;
              if (status.durationMillis > 0) {
                onVideoProgress?.(
                  Math.min(1, status.positionMillis / status.durationMillis),
                );
              }
              if (status.didJustFinish) onVideoEnd?.();
            }}
            posterSource={posterUri ? {uri: posterUri} : undefined}
            usePoster={Boolean(posterUri)}
            onError={recoverFromBadSource}
            onLoad={status => {
              if (!isPausedRef.current) {
                nativeVideoRef.current?.playAsync?.().catch(() => {});
              }
              const ns = status?.naturalSize;
              if (ns?.width && ns?.height) {
                let nw = ns.width;
                let nh = ns.height;
                if (ns.orientation === 'portrait' && nw > nh) {
                  nw = ns.height;
                  nh = ns.width;
                }
                applyNaturalSize(nw, nh);
              } else {
                onReadyRef.current?.();
              }
            }}
            onReadyForDisplay={event => {
              const ns = event?.naturalSize;
              if (ns?.width && ns?.height) {
                applyNaturalSize(ns.width, ns.height);
              } else {
                onReadyRef.current?.();
              }
            }}
          />
        ) : null}
      </View>
    );
  }

  const imageSized = imageLayout != null;
  return (
    <View style={styles.mediaVideoClip}>
      <Image
        key={String(uri)}
        source={{uri: String(uri)}}
        style={[
          imageSized ? imageLayout : styles.mediaFullScreen,
          styles.storyImageVisible,
        ]}
        resizeMode="contain"
        onLoad={event => {
          const src = event?.nativeEvent?.source;
          if (src?.width && src?.height) {
            applyImageNaturalSize(src.width, src.height);
            return;
          }
          applyImageFallbackLayout();
        }}
        onError={applyImageFallbackLayout}
      />
    </View>
  );
}

function StoryRingSlidePanel({
  ring,
  slideIndex = 0,
  isMuted,
  isPaused,
  isActive,
  onReady,
  onMediaLayout,
  overlayBand,
  onVideoProgress,
  onVideoEnd,
}) {
  const slides = ring?.slides || [];
  const slide = slides[slideIndex] || slides[0] || null;
  const slideUri = slide ? resolveStorySlideUri(slide) : null;
  const [mediaLoading, setMediaLoading] = useState(false);
  const [mediaFrame, setMediaFrame] = useState(null);
  const mediaReadyTimerRef = useRef(null);
  const readyUriRef = useRef(null);

  useEffect(() => {
    readyUriRef.current = null;
    setMediaFrame(null);
  }, [slideUri]);

  useEffect(() => {
    if (!isActive) {
      setMediaLoading(false);
      return undefined;
    }
    // Neighbor stories stay mounted; becoming active must not flash a spinner.
    if (slideUri && readyUriRef.current === slideUri) {
      setMediaLoading(false);
      return undefined;
    }
    // Images paint immediately — no overlay. Videos show a poster instead.
    if (slide?.media_type !== 'video') {
      setMediaLoading(false);
      return undefined;
    }
    setMediaLoading(true);
    if (mediaReadyTimerRef.current) {
      clearTimeout(mediaReadyTimerRef.current);
    }
    mediaReadyTimerRef.current = setTimeout(() => {
      setMediaLoading(false);
    }, MEDIA_READY_TIMEOUT_MS);
    return () => {
      if (mediaReadyTimerRef.current) {
        clearTimeout(mediaReadyTimerRef.current);
        mediaReadyTimerRef.current = null;
      }
    };
  }, [isActive, slideIndex, slideUri, slide?.media_type]);

  useEffect(() => {
    const nextSlide = slides[slideIndex + 1];
    if (!nextSlide) return;
    const nextUri = resolveStorySlideUri(nextSlide);
    if (!nextUri) return;
    if (nextSlide.media_type === 'video') {
      const poster = storyPosterUri(nextUri);
      if (poster) Image.prefetch(poster).catch(() => {});
      return;
    }
    Image.prefetch(String(nextUri)).catch(() => {});
  }, [slideIndex, slides]);

  const handleMediaReady = useCallback(() => {
    readyUriRef.current = slideUri;
    if (mediaReadyTimerRef.current) {
      clearTimeout(mediaReadyTimerRef.current);
      mediaReadyTimerRef.current = null;
    }
    setMediaLoading(false);
    if (isActive) onReady?.();
  }, [isActive, onReady, slideUri]);

  const handleMediaLayout = useCallback(
    layout => {
      if (layout && Number(layout.width) > 0 && Number(layout.height) > 0) {
        const frame = {
          width: Number(layout.width),
          height: Number(layout.height),
        };
        setMediaFrame(frame);
        if (isActive) onMediaLayout?.(frame);
        return;
      }
      setMediaFrame(null);
      if (isActive) onMediaLayout?.(null);
    },
    [isActive, onMediaLayout],
  );

  const storyTextPayload = (() => {
    if (!slide) return null;
    const gd = slide?.general_details;
    if (!gd || typeof gd !== 'object') return null;
    const baked = gd.post_text_baked;
    if (baked === true || baked === 'true' || baked === 't' || baked === 1) {
      return null;
    }
    return parsePostTextOverlayPayload({general_details: gd});
  })();
  const isOpenHouseStorySlide = (() => {
    if (!slide) return false;
    const listing = {
      general_details: slide.general_details,
      description: slide.description,
    };
    if (isSalesImageCompanionListing(listing)) return false;
    if (!slide.general_details) return false;
    return isOpenHouseListing(listing);
  })();
  const openHouseOverlayText = (() => {
    if (!isOpenHouseStorySlide) return '';
    const details = getOpenHouseDetailsFromListing({
      general_details: slide.general_details,
    });
    if (!details) return '';
    return formatOpenHouseOverlayText(details.place, details.date);
  })();
  // Same band + scale as TikTok feed. Do not wait for mediaFrame — that delayed
  // text until after the user had already moved on.
  const showLiveText =
    !!storyTextPayload?.overlays?.length && overlayBand?.height > 0;
  const showOpenHouseOverlay = isOpenHouseStorySlide;

  if (!slide) {
    return (
      <View style={[styles.mediaFullScreen, styles.mediaPlaceholder]}>
        <Text style={styles.placeholderText}>אין מדיה</Text>
      </View>
    );
  }

  return (
    <View style={styles.panelFill}>
      <StorySlideMedia
        slide={slide}
        isMuted={isMuted}
        isPaused={isPaused || !isActive}
        isActive={isActive}
        onReady={handleMediaReady}
        onMediaLayout={handleMediaLayout}
        onVideoProgress={isActive ? onVideoProgress : undefined}
        onVideoEnd={isActive ? onVideoEnd : undefined}
      />
      {showLiveText ? (
        <View
          style={[
            styles.textOverlayBand,
            {
              top: overlayBand.top,
              bottom: overlayBand.bottom,
            },
          ]}
          pointerEvents="none">
          <PostTextOverlays
            overlays={storyTextPayload.overlays}
            previewWidth={storyTextPayload.previewWidth}
            previewHeight={storyTextPayload.previewHeight}
            coordsSpace={storyTextPayload.coordsSpace}
            feedWidth={overlayBand.width}
            feedHeight={overlayBand.height}
          />
        </View>
      ) : null}
      {showOpenHouseOverlay ? (
        <View
          style={[
            styles.openHouseOverlayWrap,
            postOverlayRtlDirection,
            {
              bottom: (overlayBand?.bottom ?? 0) + FEED_OVERLAY_ABOVE_BAR_GAP,
            },
          ]}
          pointerEvents="none">
          <View style={styles.openHouseTagRow}>
            <Image
              source={OPEN_HOUSE_FEED_TAG}
              style={styles.openHouseTagImage}
              resizeMode="contain"
              accessibilityLabel={OPEN_HOUSE_POST_DESCRIPTION}
            />
          </View>
          {openHouseOverlayText ? (
            <Text
              style={styles.openHouseOverlayText}
              numberOfLines={3}
              ellipsizeMode="tail">
              {openHouseOverlayText}
            </Text>
          ) : null}
        </View>
      ) : null}
      {isActive && mediaLoading && slide?.media_type === 'video' ? (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator color="#FFFFFF" size="small" />
        </View>
      ) : null}
    </View>
  );
}

const StoryViewerModal = ({
  visible,
  ring,
  prevRing = null,
  nextRing = null,
  onClose,
  onAdvanceToNextUser,
  onAdvanceToPrevUser,
  onOpenProfile,
}) => {
  const insets = useSafeAreaInsets();
  /** Same container height the TikTok feed measures with, so a post and its
   *  companion story lay their text out over an identical band. */
  const safeAreaFrame = useSafeAreaFrame();
  const overlayBand = useMemo(() => {
    const top = FEED_TOP_BAR_HEIGHT + insets.top;
    const bottom = feedBottomBarHeight(insets.bottom);
    const containerHeight =
      safeAreaFrame.height > 0
        ? safeAreaFrame.height
        : Dimensions.get('window').height;
    const height = Math.max(1, containerHeight - top - bottom);
    return {top, bottom, width: SCREEN_W, height};
  }, [insets.top, insets.bottom, safeAreaFrame.height]);
  const [slideIndex, setSlideIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isUserPanning, setIsUserPanning] = useState(false);
  const [isUserSwitching, setIsUserSwitching] = useState(false);
  const timerRef = useRef(null);
  const startRef = useRef(0);
  const rafRef = useRef(null);
  const slideIndexRef = useRef(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const baseOffsetRef = useRef(0);
  const dragStartOffsetRef = useRef(0);
  const isSwitchingRef = useRef(false);

  const slides = ring?.slides || [];
  const total = slides.length;
  const currentSlide = total ? slides[slideIndex] : null;
  const hasPrevUser = Boolean(prevRing?.slides?.length);
  const hasNextUser = Boolean(nextRing?.slides?.length);

  const pagerPanels = useMemo(() => {
    const panels = [];
    if (hasPrevUser) {
      panels.push({key: `prev-${prevRing.subscription_id}`, ring: prevRing});
    }
    if (ring) {
      panels.push({key: `current-${ring.subscription_id}`, ring});
    }
    if (hasNextUser) {
      panels.push({key: `next-${nextRing.subscription_id}`, ring: nextRing});
    }
    return panels;
  }, [hasPrevUser, hasNextUser, prevRing, nextRing, ring]);

  const currentPanelIndex = hasPrevUser ? 1 : 0;

  slideIndexRef.current = slideIndex;

  const syncBaseOffset = useCallback(
    (animated = false) => {
      const base = pagerOffsetForIndex(currentPanelIndex, pagerPanels.length);
      baseOffsetRef.current = base;
      dragStartOffsetRef.current = base;
      if (animated) {
        Animated.timing(translateX, {
          toValue: base,
          duration: USER_SWITCH_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      } else {
        translateX.setValue(base);
      }
    },
    [currentPanelIndex, pagerPanels.length, translateX],
  );

  useEffect(() => {
    preloadRingImages(ring);
  }, [ring?.subscription_id]);

  useEffect(() => {
    preloadRingImages(prevRing);
    preloadRingImages(nextRing);
  }, [prevRing?.subscription_id, nextRing?.subscription_id]);

  useEffect(() => {
    if (!visible || !total) {
      slideIndexRef.current = 0;
      setSlideIndex(0);
      setProgress(0);
      setIsUserPanning(false);
      setIsUserSwitching(false);
      isSwitchingRef.current = false;
      return;
    }
    slideIndexRef.current = 0;
    setSlideIndex(0);
    setProgress(0);
    setIsUserSwitching(false);
    isSwitchingRef.current = false;
  }, [visible, ring?.subscription_id, total]);

  useEffect(() => {
    if (!visible) return;
    syncBaseOffset(false);
  }, [visible, ring?.subscription_id, currentPanelIndex, syncBaseOffset]);

  const clearTimers = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }, []);

  const advanceToNextUser = useCallback(() => {
    if (onAdvanceToNextUser) {
      onAdvanceToNextUser();
      return;
    }
    onClose?.();
  }, [onAdvanceToNextUser, onClose]);

  const advanceToPrevUser = useCallback(() => {
    if (prevRing && onAdvanceToPrevUser) {
      onAdvanceToPrevUser();
    }
  }, [prevRing, onAdvanceToPrevUser]);

  const commitUserSwitch = useCallback(
    (direction, releaseVelocity = 0) => {
      if (isSwitchingRef.current) return;
      isSwitchingRef.current = true;
      setIsUserSwitching(true);
      const base = baseOffsetRef.current;
      const target =
        direction === 'next'
          ? base - SCREEN_W
          : direction === 'prev'
            ? base + SCREEN_W
            : base;

      Animated.spring(translateX, {
        toValue: target,
        velocity: releaseVelocity,
        useNativeDriver: true,
        tension: 148,
        friction: 22,
        restDisplacementThreshold: 0.5,
        restSpeedThreshold: 0.5,
      }).start(({finished}) => {
        isSwitchingRef.current = false;
        setIsUserSwitching(false);
        if (!finished) {
          syncBaseOffset(false);
          return;
        }
        if (direction === 'next') {
          advanceToNextUser();
        } else if (direction === 'prev') {
          advanceToPrevUser();
        }
        syncBaseOffset(false);
      });
    },
    [advanceToNextUser, advanceToPrevUser, syncBaseOffset, translateX],
  );

  const goNext = useCallback(() => {
    const i = slideIndexRef.current;
    if (i + 1 >= total) {
      if (hasNextUser) {
        commitUserSwitch('next');
      } else {
        advanceToNextUser();
      }
      return;
    }
    setSlideIndex(i + 1);
  }, [total, advanceToNextUser, hasNextUser, commitUserSwitch]);

  const goPrev = useCallback(() => {
    const i = slideIndexRef.current;
    if (i > 0) {
      setSlideIndex(i - 1);
      return;
    }
    if (hasPrevUser) {
      commitUserSwitch('prev');
    } else {
      advanceToPrevUser();
    }
  }, [advanceToPrevUser, hasPrevUser, commitUserSwitch]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !isSwitchingRef.current,
        onMoveShouldSetPanResponder: (_, gestureState) =>
          !isSwitchingRef.current &&
          (Math.abs(gestureState.dx) > STORY_TAP_MOVE_SLOP ||
            Math.abs(gestureState.dy) > STORY_TAP_MOVE_SLOP),
        onMoveShouldSetPanResponderCapture: (_, gestureState) =>
          !isSwitchingRef.current &&
          Math.abs(gestureState.dx) > Math.abs(gestureState.dy) &&
          Math.abs(gestureState.dx) > 10,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          clearTimers();
          translateX.stopAnimation(value => {
            dragStartOffsetRef.current =
              typeof value === 'number' ? value : baseOffsetRef.current;
          });
        },
        onPanResponderMove: (_, gestureState) => {
          const dx = storyPanDx(gestureState.dx);
          if (
            Math.abs(dx) > STORY_TAP_MOVE_SLOP ||
            Math.abs(gestureState.dy) > STORY_TAP_MOVE_SLOP
          ) {
            setIsUserPanning(true);
          }
          let next = dragStartOffsetRef.current + dx;
          const base = baseOffsetRef.current;
          const {minX, maxX} = pagerOffsetBounds(pagerPanels.length);
          if (!hasPrevUser && next > base) {
            next = base + dx * PAGER_RUBBER_BAND;
          } else if (!hasNextUser && next < base) {
            next = base + dx * PAGER_RUBBER_BAND;
          } else {
            next = Math.max(minX, Math.min(maxX, next));
          }
          translateX.setValue(next);
        },
        onPanResponderRelease: (_, gestureState) => {
          setIsUserPanning(false);
          const dx = storyPanDx(gestureState.dx);
          const dy = gestureState.dy;
          const vx = storyPanDx(gestureState.vx);
          const threshold = SCREEN_W * SWIPE_COMMIT_FRACTION;
          const flingNext = vx <= -SWIPE_COMMIT_VELOCITY;
          const flingPrev = vx >= SWIPE_COMMIT_VELOCITY;
          const releaseVelocity = vx * 1000;
          const isHorizontalSwipe =
            Math.abs(dx) > Math.abs(dy) &&
            (Math.abs(dx) > threshold || flingNext || flingPrev);

          // Finger swipe → switch user at any slide (Instagram-style).
          if (isHorizontalSwipe) {
            if ((dx <= -threshold || flingNext) && hasNextUser) {
              commitUserSwitch('next', releaseVelocity);
              return;
            }
            if ((dx >= threshold || flingPrev) && hasPrevUser) {
              commitUserSwitch('prev', releaseVelocity);
              return;
            }
            if ((dx <= -threshold || flingNext) && !hasNextUser) {
              Animated.timing(translateX, {
                toValue: baseOffsetRef.current - SCREEN_W * PAGER_RUBBER_BAND,
                duration: USER_SWITCH_MS,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
              }).start(({finished}) => {
                if (finished) onClose?.();
                else syncBaseOffset(false);
              });
              return;
            }

            Animated.spring(translateX, {
              toValue: baseOffsetRef.current,
              velocity: releaseVelocity,
              useNativeDriver: true,
              tension: 148,
              friction: 22,
            }).start();
            return;
          }

          // Short press → previous / next slide within the current user.
          if (
            Math.abs(dx) < STORY_TAP_MOVE_SLOP &&
            Math.abs(dy) < STORY_TAP_MOVE_SLOP
          ) {
            if (isStoryTapInPrevZone(gestureState)) {
              goPrev();
            } else {
              goNext();
            }
            return;
          }

          Animated.spring(translateX, {
            toValue: baseOffsetRef.current,
            velocity: releaseVelocity,
            useNativeDriver: true,
            tension: 148,
            friction: 22,
          }).start();
        },
        onPanResponderTerminate: () => {
          setIsUserPanning(false);
          Animated.spring(translateX, {
            toValue: baseOffsetRef.current,
            useNativeDriver: true,
            tension: 148,
            friction: 22,
          }).start();
        },
      }),
    [
      clearTimers,
      commitUserSwitch,
      goNext,
      goPrev,
      hasNextUser,
      hasPrevUser,
      onClose,
      pagerPanels.length,
      syncBaseOffset,
      translateX,
    ],
  );

  useEffect(() => {
    if (!visible || !ring || !total || isUserPanning || isUserSwitching) return;
    clearTimers();
    const slide = ring.slides[slideIndex];
    if (slide?.media_type === 'video') {
      setProgress(0);
      return;
    }
    setProgress(0);
    startRef.current = Date.now();

    const tick = () => {
      const elapsed = Date.now() - startRef.current;
      const p = Math.min(1, elapsed / STORY_DURATION_MS);
      setProgress(p);
      if (p >= 1) {
        goNext();
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return clearTimers;
  }, [
    visible,
    slideIndex,
    total,
    goNext,
    clearTimers,
    ring,
    isUserPanning,
    isUserSwitching,
  ]);

  const onPressProfile = useCallback(() => {
    if (!ring) return;
    clearTimers();
    onOpenProfile?.(ring);
  }, [ring, onOpenProfile, clearTimers]);

  if (!ring || total === 0) return null;

  const overlayPadTop = Math.max(insets.top, Platform.OS === 'ios' ? 8 : 4);
  const blockTapZones = isUserPanning || isUserSwitching;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      statusBarTranslucent={Platform.OS === 'android'}
      onRequestClose={onClose}>
      <View style={styles.root}>
        <View style={[styles.mediaLayer, storyPagerLtrStyle]}>
          <Animated.View
            style={[
              styles.pagerRow,
              storyPagerLtrStyle,
              {
                flexDirection: storyLtrRow,
                width: pagerPanels.length * SCREEN_W,
                transform: [{translateX}],
              },
            ]}>
            {pagerPanels.map((panel, index) => {
              const isCurrent = index === currentPanelIndex;
              return (
                <View
                  key={String(panel.ring?.subscription_id || panel.key)}
                  style={[styles.panelPage, {width: SCREEN_W}]}>
                  <StoryRingSlidePanel
                    ring={panel.ring}
                    slideIndex={isCurrent ? slideIndex : 0}
                    isMuted={isMuted}
                    isPaused={!isCurrent || isUserPanning || isUserSwitching}
                    isActive={isCurrent}
                    overlayBand={overlayBand}
                    onVideoProgress={isCurrent ? setProgress : undefined}
                    onVideoEnd={isCurrent ? goNext : undefined}
                  />
                </View>
              );
            })}
          </Animated.View>
        </View>

        {/* Full-screen gestures: swipe = switch user; tap = next/prev slide. */}
        <View
          style={styles.gestureLayer}
          pointerEvents={blockTapZones ? 'none' : 'auto'}
          {...panResponder.panHandlers}
        />

        <LinearGradient
          colors={['rgba(0,0,0,0.4)', 'rgba(0,0,0,0)']}
          locations={[0, 1]}
          style={[styles.overlayTop, {paddingTop: overlayPadTop}]}
          pointerEvents="box-none">
          <View style={[styles.progressRow, {flexDirection: storyLtrRow}]}>
            {slides.map((s, i) => {
              let fillWidth = '0%';
              if (i < slideIndex) {
                fillWidth = '100%';
              } else if (i === slideIndex) {
                fillWidth = `${progress * 100}%`;
              }
              return (
                <View key={s.id || i} style={styles.progressTrack}>
                  <LinearGradient
                    colors={PROFILE_RING_COLORS}
                    locations={PROFILE_RING_LOCATIONS}
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 0}}
                    style={[
                      styles.progressFill,
                      {
                        width: fillWidth,
                        alignSelf: progressFillAlign,
                      },
                    ]}
                  />
                </View>
              );
            })}
          </View>

          <View style={[styles.topBar, {flexDirection: storyLtrRow}]}>
            <TouchableOpacity
              style={[styles.userRow, {flexDirection: storyLtrRow}]}
              onPress={onPressProfile}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={`פרופיל של ${ring.display_name || 'משתמש'}`}>
              <ProfileAvatar
                uri={ring.profile_image_url}
                name={ring.display_name}
                size={52}
                subscriptionType={ring}
              />
              <Text style={styles.userName} numberOfLines={1}>
                {ring.display_name || 'משתמש'}
              </Text>
            </TouchableOpacity>
            <View style={[styles.actionsRow, {flexDirection: storyLtrRow}]}>
              <TouchableOpacity
                onPress={() => setIsMuted(m => !m)}
                style={styles.actionBtn}
                hitSlop={8}
                activeOpacity={0.7}>
                <MaterialCommunityIcons
                  name={isMuted ? 'volume-off' : 'volume-high'}
                  size={24}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onClose}
                style={styles.actionBtn}
                hitSlop={8}
                activeOpacity={0.7}>
                <MaterialCommunityIcons
                  name="close"
                  size={28}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
            </View>
          </View>
        </LinearGradient>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000',
  },
  mediaLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
    overflow: 'hidden',
  },
  pagerRow: {
    height: '100%',
  },
  panelPage: {
    height: '100%',
    overflow: 'hidden',
  },
  panelFill: {
    flex: 1,
    backgroundColor: '#000',
  },
  /** Same inset band as TikTok feed — overlay coords land identically. */
  textOverlayBand: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  openHouseOverlayWrap: {
    position: 'absolute',
    left: FEED_OVERLAY_LEFT_PX,
    width: FEED_OVERLAY_TEXT_MAX_WIDTH,
    maxWidth: FEED_OVERLAY_TEXT_MAX_WIDTH,
    alignItems: flexStart,
    zIndex: 4,
  },
  openHouseTagRow: {
    width: '100%',
    alignItems: flexStart,
    marginBottom: 12,
  },
  openHouseTagImage: {
    width: 150,
    height: 56,
  },
  openHouseOverlayText: {
    color: '#F7F3E6',
    fontSize: 24,
    lineHeight: 31,
    fontFamily: 'Rubik-SemiBold',
    textAlign: hebrewTextAlign,
    writingDirection: 'rtl',
    alignSelf: 'stretch',
    width: '100%',
    maxWidth: FEED_OVERLAY_TEXT_MAX_WIDTH,
    marginBottom: 10,
    ...webTextShadow('rgba(0, 0, 0, 0.7)', 0, 1, 3),
  },
  mediaFullScreen: {
    width: '100%',
    height: '100%',
  },
  mediaVideoClip: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyImageVisible: {
    opacity: 1,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  gestureLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 5,
  },
  overlayTop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    zIndex: 10,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  progressRow: {
    gap: 4,
    marginBottom: 13,
    marginTop: 4,
  },
  progressTrack: {
    flex: 1,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.20)',
    borderRadius: 20,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 20,
  },
  topBar: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  userRow: {
    alignItems: 'center',
    gap: 13,
    flexShrink: 1,
  },
  userName: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 18,
    fontFamily: 'Rubik-SemiBold',
    fontWeight: '600',
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: {width: 0, height: 1},
    textShadowRadius: 3,
    flexShrink: 1,
  },
  actionsRow: {
    alignItems: 'center',
    gap: 12,
  },
  actionBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0d0d12',
  },
  placeholderText: {
    color: '#888',
  },
});

export default StoryViewerModal;
