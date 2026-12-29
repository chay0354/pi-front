import {
  StyleSheet,
  Text,
  ScrollView,
  View,
  Image,
  Animated,
  BackHandler,
  Platform,
  InteractionManager,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import {homeFit} from '../utils/homeFit';
import {IOS_LOOK} from '../utils/platformLook';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  memo,
} from 'react';
import {useWebSoundBlocked, wasSoundTap} from '../utils/webVideoPlay';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {LinearGradient} from 'expo-linear-gradient';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import Carusel from '../components/Carusel';
import {FeedVideoPlayer} from '../components/FeedVideoPlayer';
import HomeIntroModal, {
  getHomeHeaderLogoRect,
  HOME_HEADER_LOGO,
} from '../components/HomeIntroModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import HomeStoryStrip from '../components/HomeStoryStrip';
import {ProfileAvatar} from '../components/ProfileAvatar';
import StoryViewerModal from '../components/StoryViewerModal';
import PiAiSearchModal from '../components/PiAiSearchModal';
import {getListings, getStoriesFeed} from '../utils/api';
import {useBlockedUsers, withoutBlocked} from '../utils/blockedUsers';
import {
  DEFAULT_STORY_RINGS,
  isDefaultStoryRing,
  withDefaultStoryRings,
} from '../utils/defaultStories';
import {firstVideoUrl} from '../utils/listingGridCardFigma';
import {
  findPiPromoListing,
  hasSeenPiPromo,
  isPiPromoListing,
  markPiPromoSeen,
} from '../utils/piPromo';
import {ELEVATE_HOME_AD, isElevateHomeAd} from '../utils/elevatePromo';
import {
  cappedMuxUri,
  muxThumbnailUri,
  resolveAdVideoPlayback,
} from '../utils/videoPlayback';
import {prefetchFeedVideoUri} from '../utils/feedVideoPreload';
import {
  getBnbBusinessLogoUrl,
  getListingFeedAvatarUrl,
  shouldForceGoldRingForListing,
} from '../utils/userProfileImage';

import {
  userCategories,
  DEFAULT_HOME_CAROUSEL_CATEGORY_ID,
} from '../utils/constant';
import {flexStart, forceLtrStyle} from '../utils/rtlLayout';

const FALLBACK_PROJECT_IMAGE = require('../assets/category1.png');
const HOME_FEATURE_AD_STATE_KEY = 'homeFeatureAdRotationState';

const isFeedPostListing = listing =>
  listing?.feed_post === true ||
  listing?.feed_post === 'true' ||
  listing?.feed_post === 't';

const listingHasVideo = listing => !!firstVideoUrl(listing);

const isCompanyLikeListingType = listing => {
  const t = String(listing?.subscription_type || '')
    .trim()
    .toLowerCase();
  return t === 'company' || t === 'business';
};

const pickRandomCompanyProjectListing = (listings, excludeId = null) => {
  const candidates = (Array.isArray(listings) ? listings : []).filter(
    listing =>
      !isFeedPostListing(listing) &&
      isCompanyLikeListingType(listing) &&
      listingHasVideo(listing),
  );
  if (candidates.length === 0) return null;
  let pool = candidates;
  if (excludeId != null && String(excludeId).trim() !== '') {
    const others = candidates.filter(
      listing => String(listing?.id) !== String(excludeId),
    );
    if (others.length > 0) pool = others;
  }
  return pool[Math.floor(Math.random() * pool.length)] || null;
};

const ELEVATE_LOGO = require('../assets/elevatevision/logo_white.png');

const filterCompanyVideoListings = listings =>
  (Array.isArray(listings) ? listings : []).filter(
    listing =>
      !isFeedPostListing(listing) &&
      isCompanyLikeListingType(listing) &&
      listingHasVideo(listing),
  );

async function readFeatureAdRotationState() {
  try {
    const raw = await AsyncStorage.getItem(HOME_FEATURE_AD_STATE_KEY);
    if (!raw) return {listingId: null, playCount: 0, elevateLast: false};
    const parsed = JSON.parse(raw);
    // Prefer playCount (video loops). Fall back to legacy viewCount.
    const playCount = Math.max(
      0,
      Number(parsed?.playCount ?? parsed?.viewCount) || 0,
    );
    return {
      listingId:
        parsed?.listingId != null ? String(parsed.listingId) : null,
      playCount,
      elevateLast: parsed?.elevateLast === true,
    };
  } catch {
    return {listingId: null, playCount: 0, elevateLast: false};
  }
}

async function writeFeatureAdRotationState(state) {
  try {
    await AsyncStorage.setItem(
      HOME_FEATURE_AD_STATE_KEY,
      JSON.stringify({
        listingId: state?.listingId != null ? String(state.listingId) : null,
        playCount: Math.max(0, Number(state?.playCount) || 0),
        elevateLast: state?.elevateLast === true,
      }),
    );
  } catch {
    /* non-fatal */
  }
}

const resolveFeatureProjectVideoMedia = listing => {
  if (!listing) return null;
  if (isElevateHomeAd(listing)) return listing.media;
  const videoUri = firstVideoUrl(listing);
  if (!videoUri) return null;
  // Same Mux path as TikTok feed: capped HLS + first-frame poster. In the app
  // (expo-video) play HLS with the uploaded file as fallback.
  const native =
    Platform.OS !== 'web' ? resolveAdVideoPlayback(listing, '540p') : null;
  const uri = native?.uri || cappedMuxUri(videoUri, '540p');
  const fallbackUri = native?.fallbackUri || null;
  const posterUri = muxThumbnailUri(uri, {time: 0, width: 720}) || null;
  return {type: 'video', uri, fallbackUri, posterUri};
};

const getFeatureProjectName = listing => {
  if (!listing) return '';
  return String(
    listing.project_name ||
      listing.property_name ||
      listing.business_name ||
      listing.creator_business_name ||
      '',
  ).trim();
};

/** Home featured ad — same Mux player stack as TikTok listing ads (fitWidth). */
const FeatureHeroMedia = memo(function FeatureHeroMedia({
  media,
  loading,
  paused,
  hidden = false,
  fallbackSource,
  isMuted = true,
  onProgressChange,
  onPlaybackComplete,
}) {
  if (loading) {
    return (
      <View style={[styles.projectImage, styles.projectImagePlaceholder]} />
    );
  }

  // iPhone/Android: no player while Home is hidden under another screen, so
  // it holds no video decoder that the visible screen's video needs.
  if (media?.type === 'video' && media.uri && hidden && Platform.OS !== 'web') {
    return media.posterUri ? (
      <Image
        source={{uri: media.posterUri}}
        style={styles.projectImage}
        resizeMode="cover"
        fadeDuration={0}
      />
    ) : (
      <View style={[styles.projectImage, styles.projectImagePlaceholder]} />
    );
  }

  if (media?.type === 'video' && media.uri) {
    return (
      <FeedVideoPlayer
        uri={media.uri}
        fallbackUri={media.fallbackUri || null}
        posterUri={media.posterUri || ''}
        isActive={!paused}
        prewarm={paused}
        fitWidth
        muted={isMuted}
        style={styles.projectImage}
        onProgressChange={onProgressChange}
        onPlaybackComplete={onPlaybackComplete}
      />
    );
  }

  return (
    <Image
      source={fallbackSource}
      style={styles.projectImage}
      resizeMode="cover"
      fadeDuration={0}
    />
  );
});

const HomeBackground = memo(function HomeBackground({children}) {
  return (
    <View style={styles.background}>
      <Image
        source={require('../assets/background.png')}
        style={styles.backgroundImage}
        resizeMode="cover"
        fadeDuration={0}
      />
      {children}
    </View>
  );
});

const Home = ({
  onOpenSettings,
  onOpenTikTokFeed,
  onOpenSelectedProjects,
  onOpenProfessionalsDirectory,
  onOpenUserProfile,
  onOpenFeatureListing,
  onOpenElevateVision,
  onOpenStoryProfile,
  carouselCategoryId = DEFAULT_HOME_CAROUSEL_CATEGORY_ID,
  reopenAi = false,
  aiSnapshot = null,
  onAiReopenConsumed,
  onAiSnapshotChange,
  unreadChatCount = 0,
  eagerLoad = false,
  isScreenActive = true,
  onInitialContentReady,
  onComplete,
  showIntroModal = false,
  onIntroModalShown,
  onIntroFirstPaint,
  onIntroMoveStart,
}) => {
  const insets = useSafeAreaInsets();
  // A browser has no status bar over the page; keep the logo off the very edge.
  const topInset = Platform.OS === 'web' ? Math.max(insets.top, 8) : insets.top;
  const {width: windowWidth, height: windowHeight} = useWindowDimensions();
  const {
    scale: homeScale,
    cardScale,
    cardMargin,
    logoScale,
    ringScale,
    gaps: closedGaps,
  } = homeFit(
    windowWidth,
    windowHeight - topInset - insets.bottom / 2,
  );
  const webSideways = Platform.OS === 'web' && windowWidth > windowHeight;
  const logoImageRef = useRef(null);
  const [logoRevealed, setLogoRevealed] = useState(!showIntroModal);
  // Seed with layout math so the intro never animates to a stale/high measure.
  const [logoTargetLayout, setLogoTargetLayout] = useState(() =>
    getHomeHeaderLogoRect(windowWidth, topInset, homeScale * logoScale),
  );

  useEffect(() => {
    setLogoTargetLayout(getHomeHeaderLogoRect(windowWidth, topInset, homeScale * logoScale));
  }, [windowWidth, topInset, homeScale, logoScale]);
  const [allStoryRings, setStoryRings] = useState(DEFAULT_STORY_RINGS);
  const blockedUsers = useBlockedUsers();
  const storyRings = useMemo(
    () => withoutBlocked(allStoryRings, ring => ring?.subscription_id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allStoryRings, blockedUsers],
  );
  const [storiesLoading, setStoriesLoading] = useState(eagerLoad);
  const [viewerRing, setViewerRing] = useState(null);
  const [viewerVisible, setViewerVisible] = useState(false);
  // Start already flipped to the Pi AI back face when returning from a listing
  // that was opened out of the Pi AI results.
  const flipProgress = useRef(new Animated.Value(reopenAi ? 1 : 0)).current;
  const flippedRef = useRef(reopenAi);
  const [flipped, setFlipped] = useState(reopenAi);
  const flipAnimRef = useRef(null);
  const [aiMounted, setAiMounted] = useState(reopenAi);
  const [featureListing, setFeatureListing] = useState(null);
  const [featureMediaLoading, setFeatureMediaLoading] = useState(true);
  const featureListingRef = useRef(null);
  const featureAdVisitRef = useRef(0);
  const prevScreenActiveRef = useRef(false);
  // Only the "pi" promo starts with sound. The speaker changes the current video only.
  const [featureSound, setFeatureSound] = useState(null);
  const featureMuted =
    featureSound && featureSound.id === featureListing?.id
      ? featureSound.muted
      : !isPiPromoListing(featureListing);
  const soundBlocked = useWebSoundBlocked();
  const [featureProgress, setFeatureProgress] = useState(0);
  const logoTapCountRef = useRef(0);
  const logoTapResetTimerRef = useRef(null);
  const initialReadySentRef = useRef(false);
  const storiesRequestRef = useRef(0);

  // Consume the one-shot reopen flag once we've restored the flipped state.
  useEffect(() => {
    onComplete?.();
    if (reopenAi) {
      onAiReopenConsumed?.();
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const LOGO_TAPS_TO_OPEN_AI = 3;
  const LOGO_TAP_RESET_MS = 700;

  const loadStories = useCallback(async ({silent = false} = {}) => {
    const requestId = ++storiesRequestRef.current;
    if (!silent) {
      setStoriesLoading(true);
    }
    try {
      const res = await getStoriesFeed({limit: 80});
      if (requestId !== storiesRequestRef.current) return;
      if (res?.success === false || !Array.isArray(res?.rings)) return;
      setStoryRings(withDefaultStoryRings(res.rings));
    } catch (_) {
      /* keep the strip visible with the last good payload */
    } finally {
      if (requestId === storiesRequestRef.current && !silent) {
        setStoriesLoading(false);
      }
    }
  }, []);

  const loadFeatureAdListing = useCallback(async ({forceRotate = false} = {}) => {
    const visitId = ++featureAdVisitRef.current;
    setFeatureMediaLoading(true);
    try {
      const res = await getListings({
        status: 'published',
        category: 1,
        subscription_type: 'company,business',
      });
      if (visitId !== featureAdVisitRef.current) return;

      const videoListings = filterCompanyVideoListings(res?.listings);
      const candidates = videoListings.filter(item => !isPiPromoListing(item));
      // The "pi" promo opens Home once, on the first entry to the app.
      const promo =
        forceRotate || (await hasSeenPiPromo())
          ? null
          : findPiPromoListing(videoListings);
      const stored = await readFeatureAdRotationState();
      if (visitId !== featureAdVisitRef.current) return;

      let listingId = stored.listingId;
      const currentMissing =
        listingId &&
        !candidates.some(item => String(item.id) === String(listingId));
      const shouldRotate = forceRotate || currentMissing;

      let picked = promo;
      if (picked) {
        listingId = String(picked.id);
      } else if (!shouldRotate && listingId) {
        picked =
          candidates.find(item => String(item.id) === String(listingId)) ||
          null;
      }
      if (!picked) {
        picked = pickRandomCompanyProjectListing(
          candidates,
          shouldRotate ? listingId : null,
        );
        listingId = picked?.id != null ? String(picked.id) : null;
      }

      // Elevate Vision's ad takes turns with the projects. Each visit changes
      // the turn: its video is long, and few would stay to its end. The project
      // picked above keeps its place for the next turn.
      const elevateTurn = !promo && !stored.elevateLast;
      if (elevateTurn) picked = ELEVATE_HOME_AD;

      await writeFeatureAdRotationState({
        listingId,
        playCount: 0,
        elevateLast: elevateTurn,
      });
      if (visitId !== featureAdVisitRef.current) return;
      if (promo) markPiPromoSeen();

      featureListingRef.current = picked;
      setFeatureListing(picked);
    } catch (_) {
      if (visitId !== featureAdVisitRef.current) return;
      featureListingRef.current = null;
      setFeatureListing(null);
    } finally {
      if (visitId === featureAdVisitRef.current) {
        setFeatureMediaLoading(false);
      }
    }
  }, []);

  const handleFeaturePlaybackComplete = useCallback(async () => {
    const currentId =
      featureListingRef.current?.id != null
        ? String(featureListingRef.current.id)
        : null;
    if (!currentId) return;
    if (isElevateHomeAd(featureListingRef.current)) {
      loadFeatureAdListing();
      return;
    }

    const stored = await readFeatureAdRotationState();
    // Ignore stale completions after we've already rotated away.
    if (stored.listingId && stored.listingId !== currentId) return;

    loadFeatureAdListing({forceRotate: true});
  }, [loadFeatureAdListing]);

  useEffect(() => {
    if (!isScreenActive) {
      prevScreenActiveRef.current = false;
      return undefined;
    }
    const justActivated = !prevScreenActiveRef.current;
    prevScreenActiveRef.current = true;
    if (!justActivated) return undefined;

    const runVisit = () => {
      loadFeatureAdListing();
      // Stories published while away (e.g. a new feed post) must appear in the strip.
      loadStories({silent: true});
    };
    if (eagerLoad) {
      runVisit();
      return undefined;
    }
    const task = InteractionManager.runAfterInteractions(runVisit);
    return () => task.cancel();
  }, [isScreenActive, eagerLoad, loadFeatureAdListing, loadStories]);

  useEffect(() => {
    if (eagerLoad) {
      loadStories();
      return undefined;
    }
    const task = InteractionManager.runAfterInteractions(() => {
      loadStories();
    });
    return () => task.cancel();
  }, [eagerLoad, loadStories]);

  useEffect(() => {
    if (!onInitialContentReady || initialReadySentRef.current) return;
    if (storiesLoading || featureMediaLoading) return;
    initialReadySentRef.current = true;
    onInitialContentReady();
  }, [storiesLoading, featureMediaLoading, onInitialContentReady]);

  const featureMedia = featureListing
    ? resolveFeatureProjectVideoMedia(featureListing)
    : null;
  const isElevateAd = isElevateHomeAd(featureListing);
  const featureAvatarUrl = featureListing
    ? getListingFeedAvatarUrl(featureListing)
    : null;
  const featureAvatarFallback = (() => {
    if (!featureListing) return null;
    const logo = getBnbBusinessLogoUrl(featureListing);
    return logo && logo !== featureAvatarUrl ? logo : null;
  })();

  // Warm poster + first video segments as soon as the ad is picked.
  useEffect(() => {
    if (!featureMedia?.uri) return;
    if (featureMedia.posterUri) {
      Image.prefetch(String(featureMedia.posterUri)).catch(() => {});
    }
    prefetchFeedVideoUri(featureMedia.uri);
  }, [featureMedia?.uri, featureMedia?.posterUri]);

  useEffect(() => {
    setFeatureSound(null);
    setFeatureProgress(0);
  }, [featureMedia?.uri]);

  const handleFeatureProgressChange = useCallback(progress => {
    setFeatureProgress(progress);
  }, []);

  const handleOpenFeatureListing = useCallback(() => {
    if (isElevateHomeAd(featureListing)) {
      onOpenElevateVision?.();
      return;
    }
    if (!featureListing || typeof onOpenFeatureListing !== 'function') return;
    onOpenFeatureListing(featureListing);
  }, [featureListing, onOpenElevateVision, onOpenFeatureListing]);

  const toggleFlip = useCallback(() => {
    if (flipAnimRef.current) flipAnimRef.current.stop();
    const target = flippedRef.current ? 0 : 1;
    if (target === 1) {
      setAiMounted(true);
    }
    flippedRef.current = !flippedRef.current;
    setFlipped(flippedRef.current);
    flipAnimRef.current = Animated.timing(flipProgress, {
      toValue: target,
      duration: 650,
      // Layout-thread animation so perspective + rotateY + backfaceVisibility
      // render reliably on iOS/Android (native driver skips 3D flip).
      useNativeDriver: false,
    });
    flipAnimRef.current.start();
  }, [flipProgress]);

  // Browser back closes the Pi AI side instead of leaving the site.
  useEffect(() => {
    if (Platform.OS !== 'web' || !flipped || !isScreenActive) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      toggleFlip();
      return true;
    });
    return () => sub.remove();
  }, [flipped, isScreenActive, toggleFlip]);

  const onLogoPress = useCallback(() => {
    logoTapCountRef.current += 1;
    if (logoTapResetTimerRef.current) {
      clearTimeout(logoTapResetTimerRef.current);
    }
    if (logoTapCountRef.current >= LOGO_TAPS_TO_OPEN_AI) {
      logoTapCountRef.current = 0;
      logoTapResetTimerRef.current = null;
      toggleFlip();
      return;
    }
    logoTapResetTimerRef.current = setTimeout(() => {
      logoTapCountRef.current = 0;
      logoTapResetTimerRef.current = null;
    }, LOGO_TAP_RESET_MS);
  }, [toggleFlip]);

  useEffect(
    () => () => {
      if (logoTapResetTimerRef.current) {
        clearTimeout(logoTapResetTimerRef.current);
      }
    },
    [],
  );

  const frontRotate = flipProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });
  const backRotate = flipProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['180deg', '360deg'],
  });
  // Browsers may show the mirrored back of a turned face: hide it at half turn.
  const isWeb = Platform.OS === 'web';
  const frontOpacity = isWeb
    ? flipProgress.interpolate({
        inputRange: [0, 0.499, 0.5, 1],
        outputRange: [1, 1, 0, 0],
      })
    : 1;
  const backOpacity = isWeb
    ? flipProgress.interpolate({
        inputRange: [0, 0.499, 0.5, 1],
        outputRange: [0, 0, 1, 1],
      })
    : 1;

  const handleOpenRing = useCallback(ring => {
    if (!ring?.slides?.length) return;
    setViewerRing(ring);
    setViewerVisible(true);
  }, []);

  const handleCloseViewer = useCallback(() => {
    setViewerVisible(false);
    setViewerRing(null);
    loadStories({silent: true});
  }, [loadStories]);

  const handleOpenStoryProfile = useCallback(
    ring => {
      if (!ring?.subscription_id || isDefaultStoryRing(ring)) return;
      setViewerVisible(false);
      setViewerRing(null);
      onOpenStoryProfile?.(ring);
    },
    [onOpenStoryProfile],
  );

  /** Next ring in strip order (left → right on the home row). */
  const handleAdvanceToNextUser = useCallback(() => {
    if (!viewerRing) {
      handleCloseViewer();
      return;
    }
    const currentIndex = storyRings.findIndex(
      r => String(r.subscription_id) === String(viewerRing.subscription_id),
    );
    for (let i = currentIndex + 1; i < storyRings.length; i++) {
      if (storyRings[i]?.slides?.length) {
        setViewerRing(storyRings[i]);
        return;
      }
    }
    handleCloseViewer();
  }, [viewerRing, storyRings, handleCloseViewer]);

  /** Previous ring in strip order (right → left on the home row). */
  const handleAdvanceToPrevUser = useCallback(() => {
    if (!viewerRing) return;
    const currentIndex = storyRings.findIndex(
      r => String(r.subscription_id) === String(viewerRing.subscription_id),
    );
    for (let i = currentIndex - 1; i >= 0; i--) {
      if (storyRings[i]?.slides?.length) {
        setViewerRing(storyRings[i]);
        return;
      }
    }
  }, [viewerRing, storyRings]);

  const viewerRingIndex = useMemo(() => {
    if (!viewerRing?.subscription_id) return -1;
    return storyRings.findIndex(
      r => String(r.subscription_id) === String(viewerRing.subscription_id),
    );
  }, [viewerRing, storyRings]);

  const viewerPrevRing = useMemo(() => {
    if (viewerRingIndex <= 0) return null;
    for (let i = viewerRingIndex - 1; i >= 0; i--) {
      if (storyRings[i]?.slides?.length) return storyRings[i];
    }
    return null;
  }, [viewerRingIndex, storyRings]);

  const viewerNextRing = useMemo(() => {
    if (viewerRingIndex < 0) return null;
    for (let i = viewerRingIndex + 1; i < storyRings.length; i++) {
      if (storyRings[i]?.slides?.length) return storyRings[i];
    }
    return null;
  }, [viewerRingIndex, storyRings]);

  const handleCategorySelect = useCallback(
    category => {
      onOpenTikTokFeed?.(category);
    },
    [onOpenTikTokFeed],
  );

  const frontFace = (
    <>
      <TouchableOpacity
        onPress={onOpenSettings}
        activeOpacity={0.85}
        style={styles.menuWrap}
        hitSlop={{top: 12, bottom: 12, left: 12, right: 12}}
        accessibilityRole="button"
        accessibilityLabel="תפריט">
        <Image source={require('../assets/menu.png')} style={styles.menu} />
        {unreadChatCount > 0 ? (
          <View
            style={styles.menuBadge}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants">
            <Image
              source={require('../assets/chat/plane.png')}
              style={styles.menuBadgeImage}
              resizeMode="contain"
            />
          </View>
        ) : null}
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onLogoPress}
        accessibilityRole="button"
        accessibilityLabel="Pi AI">
        <Image
          ref={logoImageRef}
          source={require('../assets/homeLogo.png')}
          style={[
            styles.logo,
            cardMargin != null && {
              width: HOME_HEADER_LOGO.width * logoScale,
              height: HOME_HEADER_LOGO.height * logoScale,
              marginBottom: -6 - 12 * closedGaps,
            },
            !logoRevealed && styles.logoHidden,
          ]}
          onLayout={() => {
            // Optional refine — only accepted in HomeIntroModal when close to
            // the computed header rect (3D flip face can skew measureInWindow).
            requestAnimationFrame(() => {
              logoImageRef.current?.measureInWindow?.((x, y, width, height) => {
                if (width > 0 && height > 0) {
                  setLogoTargetLayout({x, y, width, height});
                }
              });
            });
          }}
        />
      </TouchableOpacity>

      <View style={styles.content}>
        <View style={styles.carouselLift}>
          <Carusel
            categoriesList={userCategories}
            initialCategoryId={carouselCategoryId}
            onCategorySelect={handleCategorySelect}
            isActive={isScreenActive}
          />
        </View>
        {/* Tight header: pull up toward the carousel so the project video
            card below gains the freed height (grows toward the top). */}
        <View
          style={[styles.profileBarHeader, {marginTop: -14 - 24 * closedGaps, marginBottom: 2}]}>
          <Text style={styles.profileBarHeaderText}>פרויקטים נבחרים</Text>
          <TouchableOpacity
            onPress={() => onOpenSelectedProjects?.()}
            style={styles.profileBarHeaderButton}>
            <Text style={styles.profileBarHeaderButtonText}>חפשו עוד</Text>
          </TouchableOpacity>
        </View>
        <View
          style={[
            styles.projectCardSlot,
            cardMargin != null && {marginHorizontal: cardMargin},
          ]}>
          <View
            style={
              cardMargin != null
                ? // The card itself is not drawn smaller with the canvas.
                  scaledBox(cardScale / homeScale)
                : styles.webCanvas
            }>
          <TouchableOpacity
            activeOpacity={featureListing ? 0.92 : 1}
            disabled={!featureListing || featureMediaLoading}
            onPress={handleOpenFeatureListing}
            style={styles.projectCardWrap}
            accessibilityRole="button"
            accessibilityLabel={
              isElevateAd
                ? 'פרסומת: סיור וירטואלי של Elevate Vision'
                : isPiPromoListing(featureListing)
                  ? 'הכירו את פאי'
                  : 'פתח מודעת פרויקט'
            }>
            <View style={styles.videoContainer}>
              <FeatureHeroMedia
                media={featureMedia}
                loading={featureMediaLoading}
                paused={flipped || !isScreenActive || viewerVisible}
                hidden={!isScreenActive}
                fallbackSource={FALLBACK_PROJECT_IMAGE}
                isMuted={featureMuted}
                onProgressChange={handleFeatureProgressChange}
                onPlaybackComplete={handleFeaturePlaybackComplete}
              />
              {!featureMediaLoading ? (
                <>
                  <View style={styles.projectCardDim} pointerEvents="none" />
                  <LinearGradient
                    colors={['rgba(34,31,60,0.12)', 'rgba(34,31,60,0.62)']}
                    locations={[0.3, 1]}
                    style={styles.projectCardGradient}
                    pointerEvents="none"
                  />
                  {!isPiPromoListing(featureListing) ? (
                    <View
                      style={styles.projectCardOverlay}
                      pointerEvents="none">
                      {isElevateAd ? (
                        <Image
                          source={ELEVATE_LOGO}
                          style={styles.elevateLogo}
                          resizeMode="contain"
                        />
                      ) : (
                        <Text
                          style={styles.projectCardTitle}
                          numberOfLines={2}
                          accessibilityRole="header">
                          {getFeatureProjectName(featureListing) || 'פרויקט נבחר'}
                        </Text>
                      )}
                      <Text style={styles.projectCardCta}>
                        {isElevateAd ? 'לסיור הווירטואלי' : 'צפו בפרויקט'}
                      </Text>
                    </View>
                  ) : null}
                  {isElevateAd ? (
                    <View
                      style={styles.featureAvatarLayer}
                      pointerEvents="none">
                      <Text style={styles.adLabel}>פרסומת</Text>
                    </View>
                  ) : null}
                  {featureListing && !isElevateAd ? (
                    <View
                      style={styles.featureAvatarLayer}
                      pointerEvents="none">
                      <View style={styles.featureAvatarSlot}>
                        <ProfileAvatar
                          uri={featureAvatarUrl}
                          fallbackUri={featureAvatarFallback}
                          size={46}
                          subscriptionType={featureListing}
                          forceGoldRing={shouldForceGoldRingForListing(
                            featureListing,
                          )}
                        />
                      </View>
                    </View>
                  ) : null}
                  {featureMedia?.type === 'video' ? (
                    <View
                      style={styles.videoControlsLayer}
                      pointerEvents="box-none">
                      <TouchableOpacity
                        style={styles.muteButton}
                        onPress={() => {
                          // Web: this tap already gave the ad its sound.
                          if (Platform.OS === 'web' && wasSoundTap()) return;
                          setFeatureSound({id: featureListing?.id, muted: !featureMuted});
                        }}
                        activeOpacity={0.7}
                        hitSlop={{top: 8, bottom: 8, left: 8, right: 8}}
                        accessibilityRole="button"
                        accessibilityLabel={
                          featureMuted || soundBlocked
                            ? 'הפעלת שמע'
                            : 'השתקת שמע'
                        }>
                        <MaterialCommunityIcons
                          name={
                            featureMuted || soundBlocked
                              ? 'volume-off'
                              : 'volume-high'
                          }
                          size={24}
                          color="#FFFFFF"
                        />
                      </TouchableOpacity>
                      <View style={styles.timelineTrack} pointerEvents="none">
                        <LinearGradient
                          colors={['#FFE073', '#FFBA30']}
                          locations={[0.11129, 0.86618]}
                          start={{x: 0, y: 0}}
                          end={{x: 1, y: 0}}
                          style={[
                            styles.timelineProgress,
                            {
                              width: `${Math.max(0, Math.min(100, featureProgress * 100))}%`,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ) : null}
                </>
              ) : null}
            </View>
            {isElevateAd ? null : (
              <Image
                source={require('../assets/popular.png')}
                style={styles.popularLogo}
                resizeMode="contain"
              />
            )}
          </TouchableOpacity>
          </View>
        </View>
      </View>

      <View
        style={[
          styles.profileBar,
          closedGaps > 0 && {
            paddingTop: 4 - 2 * closedGaps,
            paddingBottom: 10 - 8 * closedGaps,
          },
        ]}>
        <View
          style={[
            styles.profileBarHeader,
            closedGaps > 0 && {marginBottom: 10 - 9 * closedGaps},
          ]}>
          <Text style={styles.profileBarHeaderText}>
            בעלי מקצוע בתחום הנדל״ן
          </Text>
          <TouchableOpacity
            onPress={() => onOpenProfessionalsDirectory?.()}
            style={styles.profileBarHeaderButton}>
            <Text style={styles.profileBarHeaderButtonText}>חפשו עוד</Text>
          </TouchableOpacity>
        </View>
        <HomeStoryStrip
          rings={storyRings}
          loading={storiesLoading}
          homeScale={homeScale}
          ringScale={ringScale}
          closedGaps={closedGaps}
          onRingPress={handleOpenRing}
        />
      </View>
    </>
  );

  const handleAiOpenProfile = useCallback(
    listing => {
      // Keep the AI search flipped open in the background so that closing the
      // listing returns to the results list (App restores it on home remount).
      onOpenUserProfile?.(listing);
    },
    [onOpenUserProfile],
  );

  const backFace = aiMounted ? (
    <PiAiSearchModal
      embedded
      visible={flipped}
      onClose={toggleFlip}
      onOpenUserProfile={handleAiOpenProfile}
      initialSnapshot={aiSnapshot}
      onSnapshotChange={onAiSnapshotChange}
    />
  ) : null;

  const frontTransform = [{perspective: 1200}, {rotateY: frontRotate}];
  const backTransform = [{perspective: 1200}, {rotateY: backRotate}];

  return (
    <>
      <HomeIntroModal
        visible={showIntroModal}
        targetLayout={logoTargetLayout}
        insetsTop={topInset}
        homeScale={homeScale * logoScale}
        onShown={onIntroModalShown}
        onHidden={() => setLogoRevealed(true)}
        onFirstPaint={onIntroFirstPaint}
        onIntroMoveStart={onIntroMoveStart}
      />
      <HomeBackground>
      <View style={styles.backgroundClip}>
        <View
          style={[
            styles.safeArea,
            {paddingTop: topInset, paddingBottom: insets.bottom / 2},
          ]}>
          <View style={styles.flipRoot}>
            <Animated.View
              pointerEvents={flipped ? 'none' : 'auto'}
              collapsable={false}
              renderToHardwareTextureAndroid={false}
              style={[
                styles.flipFace,
                styles.flipFace3d,
                {
                  opacity: frontOpacity,
                  transform: frontTransform,
                },
              ]}>
              {Platform.OS === 'web' ? (
                <ScrollView
                  style={[
                    styles.webScroll,
                    !webSideways && {touchAction: 'none'},
                  ]}
                  contentContainerStyle={
                    webSideways ? styles.webSideways : styles.webFit
                  }
                  scrollEnabled={webSideways}
                  showsVerticalScrollIndicator={false}>
                  <View
                    style={
                      homeScale !== 1
                        ? scaledBox(homeScale)
                        : styles.webCanvas
                    }>
                    {frontFace}
                  </View>
                </ScrollView>
              ) : (
                frontFace
              )}
            </Animated.View>
            {aiMounted ? (
              <Animated.View
                pointerEvents={flipped ? 'auto' : 'none'}
                collapsable={false}
                renderToHardwareTextureAndroid={false}
                style={[
                  styles.flipFace,
                  styles.flipFace3dBack,
                  {
                    opacity: backOpacity,
                    transform: backTransform,
                  },
                ]}>
                {backFace}
              </Animated.View>
            ) : null}
          </View>

          <StoryViewerModal
            visible={viewerVisible}
            ring={viewerRing}
            prevRing={viewerPrevRing}
            nextRing={viewerNextRing}
            onClose={handleCloseViewer}
            onAdvanceToNextUser={handleAdvanceToNextUser}
            onAdvanceToPrevUser={handleAdvanceToPrevUser}
            onOpenProfile={handleOpenStoryProfile}
          />
        </View>
      </View>
      </HomeBackground>
    </>
  );
};

export default memo(Home);

/** Phone website: fills its parent, with everything in it drawn at `scale`. */
const scaledBox = scale => ({
  width: `${100 / scale}%`,
  height: `${100 / scale}%`,
  transform: [{scale}],
  transformOrigin: 'top right',
});

const styles = StyleSheet.create({
  background: {
    flex: 1,
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  backgroundImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  backgroundClip: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  menuWrap: {
    alignSelf: flexStart,
    marginTop: 20,
    marginStart: 26,
    position: 'relative',
  },
  menu: {
    width: 28,
    height: 20,
  },
  // Top-right of hamburger (forceRTL swaps left/right → `left` = physical right).
  menuBadge: {
    position: 'absolute',
    top: -10,
    left: -8,
    width: 26,
    height: 26,
    zIndex: 2,
    elevation: 6,
  },
  menuBadgeImage: {
    width: '100%',
    height: '100%',
  },
  safeArea: {
    flex: 1,
    overflow: 'hidden',
  },
  logo: {
    alignSelf: 'center',
    // Keep in step with HOME_HEADER_LOGO (intro animation lands here).
    // iOS only; Android keeps its Home layout unchanged.
    width: IOS_LOOK ? 143 : 130,
    height: IOS_LOOK ? 134 : 122,
    marginTop: IOS_LOOK ? -42 : -36,
    marginBottom: IOS_LOOK ? -6 : 0,
    resizeMode: 'contain',
  },
  /** Hidden until splash intro logo lands here — same asset, seamless handoff. */
  logoHidden: {
    opacity: 0,
  },
  content: {
    flex: 1,
  },
  /** Whole category carousel, shifted up without moving the project card. */
  carouselLift: {
    // Android keeps the carousel where it was before the iOS resize.
    transform: [{translateY: Platform.OS === 'android' ? 0 : -18}],
  },
  projectCardSlot: {
    flex: 1,
    marginHorizontal: 20,
  },
  projectCardWrap: {
    flex: 1,
    position: 'relative',
    overflow: 'visible',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.35,
    shadowRadius: 24,
    elevation: 10,
  },
  videoContainer: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  projectCardDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 16,
  },
  projectCardGradient: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
  },
  projectCardOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  projectCardTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    lineHeight: 26,
    fontFamily: 'Rubik-SemiBold',
    textAlign: 'center',
    marginBottom: 2,
  },
  featureAvatarLayer: {
    ...StyleSheet.absoluteFillObject,
    ...forceLtrStyle,
    zIndex: 13,
    elevation: 13,
  },
  featureAvatarSlot: {
    position: 'absolute',
    top: 10,
    // Android (Yoga 3) put `left` on the physical right, under the POPULAR
    // ribbon. iOS unchanged.
    ...(Platform.OS === 'android' ? {right: 10} : {left: 10}),
  },
  elevateLogo: {width: 150, height: 52, marginBottom: 4},
  adLabel: {
    position: 'absolute',
    top: 10,
    // Same corner as the project's avatar.
    ...(Platform.OS === 'android' ? {right: 10} : {left: 10}),
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 99,
    overflow: 'hidden',
    backgroundColor: 'rgba(0,0,0,0.5)',
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: 'Rubik-Regular',
  },
  projectCardCta: {
    color: '#FFFFFF',
    fontSize: 18,
    lineHeight: 34,
    fontFamily: 'Rubik-Regular',
    textAlign: 'center',
    textDecorationLine: 'underline',
    textDecorationColor: '#FFFFFF',
  },
  projectImage: {
    width: '100%',
    height: '100%',
    borderRadius: 16,
    backgroundColor: '#2B2A39',
  },
  heroVideoClip: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: 16,
  },
  projectImagePlaceholder: {
    backgroundColor: '#2B2A39',
  },
  videoControlsLayer: {
    ...StyleSheet.absoluteFillObject,
    ...forceLtrStyle,
    zIndex: 11,
    elevation: 11,
  },
  muteButton: {
    position: 'absolute',
    left: 18,
    bottom: 20,
    width: 24,
    height: 24,
    zIndex: 12,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 12,
  },
  timelineTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  timelineProgress: {
    height: 4,
    borderRadius: 20.456,
  },
  popularLogo: {
    position: 'absolute',
    left: -16,
    top: 5,
    width: 95,
    height: 48,
    resizeMode: 'contain',
  },
  profileBar: {
    paddingTop: 4,
    paddingBottom: 10,
  },
  profileBarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  profileBarHeaderButton: {
    paddingVertical: 5,
  },
  profileBarHeaderButtonText: {
    color: '#FFC40A',
    fontSize: 18,
    fontFamily: 'Rubik-Regular',
  },
  profileBarHeaderText: {
    color: 'white',
    fontSize: 18,
    fontFamily: 'Rubik-Regular',
  },
  profileListContentContainer: {
    gap: 17,
    paddingHorizontal: 20,
  },
  flipRoot: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  flipFace: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  webScroll: {
    flex: 1,
  },
  webFit: {
    height: '100%',
    overflow: 'hidden',
  },
  webSideways: {
    height: 780,
  },
  webCanvas: {
    flex: 1,
  },
  flipFace3d: {
    backfaceVisibility: 'hidden',
  },
  flipFace3dBack: {
    backfaceVisibility: 'hidden',
  },
  backContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  backTitle: {
    color: '#FFFFFF',
    fontSize: 26,
    fontFamily: 'Rubik-Medium',
    marginBottom: 10,
    textAlign: 'center',
  },
  backSubtitle: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 16,
    fontFamily: 'Rubik-Regular',
    textAlign: 'center',
  },
});
