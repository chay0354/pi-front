import React, {memo, useCallback, useMemo, useRef, useState} from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  Text,
  Image,
  StyleSheet,
  ActivityIndicator,
  Platform,
  I18nManager,
  useWindowDimensions,
} from 'react-native';
import {Video, ResizeMode} from 'expo-av';
import {resolveStorySlideUri} from '../utils/videoPlayback';
import ProfileAvatar, {
  PROFILE_RING_COLORS,
} from './ProfileAvatar';

/** Android keeps the story sizes it had before the Figma 7:24450 resize; iOS uses the resize. */
const STORY_LEGACY_SIZES = Platform.OS === 'android';
/** iOS (Figma 7:24450): 78pt ring, 66pt photo (6pt inset), 20pt between rings. */
const OUTER = STORY_LEGACY_SIZES ? 76 : 78;
const ITEM_SPACING = STORY_LEGACY_SIZES ? 15 : 20;
const PHOTO_INSET = 6;
/** ProfileAvatar ring band is size·3.5/82; on iOS the gap fills the rest of the inset. */
const STORY_RING_GAP = STORY_LEGACY_SIZES ? 3.5 : PHOTO_INSET - (OUTER * 3.5) / 82;

/**
 * iOS: exactly four rings fit across the screen, with the outer padding equal
 * to the space between rings, so the fifth ring starts right at the screen
 * edge and never peeks in half-cut. Rings come out a bit bigger than 78pt on
 * a normal iPhone. Android keeps its legacy sizes.
 */
const IOS_RINGS_PER_SCREEN = 4;
const IOS_EDGE = 14;
function storySizes(screenWidth, homeScale, ringScale) {
  if (STORY_LEGACY_SIZES || !(screenWidth > 0)) {
    return {outer: OUTER, spacing: ITEM_SPACING, edge: 20, gap: STORY_RING_GAP};
  }
  const appOuter = Math.min(
    96 / homeScale,
    Math.floor(
      (screenWidth - 2 * IOS_EDGE - (IOS_RINGS_PER_SCREEN - 1) * IOS_EDGE) /
        IOS_RINGS_PER_SCREEN,
    ),
  );
  // Whole points: a fraction shaves the edge of the ring in the browser.
  const outer = ringScale < 1 ? Math.floor(appOuter * ringScale) : appOuter;
  // Smaller rings: still four across, with the freed width between them.
  const spacing = IOS_EDGE + ((appOuter - outer) * 4) / 5;
  // Same proportions as the 78pt design: 6pt from ring edge to photo.
  const inset = Math.round((PHOTO_INSET * outer) / 78);
  return {
    outer,
    label: appOuter,
    spacing,
    edge: spacing,
    gap: inset - (outer * 3.5) / 82,
  };
}

/**
 * App is forceRTL, so a horizontal FlatList naturally starts on the right and
 * scrolls right→left. We want Instagram-style LTR: first ring on the physical
 * left, scroll left→right.
 *
 * Do NOT combine `inverted` with `direction: 'ltr'` — that double-flips on
 * Android/iOS. Use the scaleX unwrap instead on native RTL.
 */
const NATIVE_RTL = Platform.OS !== 'web' && I18nManager.isRTL;
const rtlUnwrapStyle = NATIVE_RTL ? {transform: [{scaleX: -1}]} : null;
const VIDEO_FILE = /\.(mp4|mov|webm|m4v|m3u8)(\?|#|$)/i;

function isRingVideoSlide(slide) {
  if (!slide) return false;
  if (String(slide.media_type || '').toLowerCase() === 'video') return true;
  const uri = String(slide.media_url || slide.media_playback_url || '');
  return VIDEO_FILE.test(uri);
}

/** Mux playback id of a slide, from its HLS URL (stream.mux.com/<id>.m3u8). */
function muxPlaybackId(slide) {
  for (const value of [slide?.media_hls_url, slide?.media_playback_url, slide?.media_url]) {
    const m = String(value || '').match(/stream\.mux\.com\/([A-Za-z0-9]+)/i);
    if (m) return m[1];
  }
  return '';
}

/**
 * What the ring shows for its newest video slide. Mux videos get a small looping GIF
 * from Mux (a few KB, no video decoder), so many rings can move at once without
 * stalling. Without Mux the ring falls back to playing the uploaded file.
 */
function ringMedia(ring) {
  const slides = Array.isArray(ring?.slides) ? ring.slides : [];
  let chosen = null;
  for (const slide of slides) {
    if (isRingVideoSlide(slide)) chosen = slide;
  }
  if (!chosen) return null;
  const direct = String(chosen.media_url || '').trim();
  const video = /\.(mp4|mov|webm|m4v)(\?|#|$)/i.test(direct)
    ? direct
    : String(resolveStorySlideUri(chosen) || direct).trim();
  const playbackId = muxPlaybackId(chosen);
  const gif = playbackId
    ? `https://image.mux.com/${playbackId}/animated.gif?width=160&fps=12&start=0&end=6`
    : '';
  return {video, gif};
}

const StoryRingVideo = memo(function StoryRingVideo({uri, gif, poster, playing}) {
  const [gifFailed, setGifFailed] = useState(false);
  const onGifError = useCallback(() => setGifFailed(true), []);
  if (gif && !gifFailed) {
    return (
      <View style={styles.videoFill} pointerEvents="none">
        {poster ? (
          <Image source={{uri: poster}} style={styles.videoFill} resizeMode="cover" />
        ) : null}
        <Image
          source={{uri: gif}}
          style={styles.videoFill}
          resizeMode="cover"
          onError={onGifError}
        />
      </View>
    );
  }
  if (!uri) return null;
  return (
    <View style={styles.videoFill} pointerEvents="none">
      {poster ? (
        <Image source={{uri: poster}} style={styles.videoFill} resizeMode="cover" />
      ) : null}
      <Video
        source={{uri}}
        style={styles.videoFill}
        resizeMode={ResizeMode.COVER}
        isLooping
        isMuted
        volume={0}
        shouldPlay={playing}
        useNativeControls={false}
      />
    </View>
  );
});

const StoryRingItem = memo(function StoryRingItem({
  ring,
  onRingPress,
  playing,
  sizes,
}) {
  const onPress = useCallback(() => onRingPress(ring), [onRingPress, ring]);
  const media = ringMedia(ring);

  return (
    <TouchableOpacity
      style={[styles.item, {width: sizes.outer, gap: sizes.labelGap}]}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityLabel={`סטוריז של ${ring.display_name || 'משתמש'}`}>
      <ProfileAvatar
        uri={ring.profile_image_url}
        name={ring.display_name}
        size={sizes.outer}
        ringGap={sizes.gap}
        gapColor={STORY_LEGACY_SIZES ? null : '#000000'}
        subscriptionType={ring}
        content={
          media ? (
            <StoryRingVideo
              uri={media.video}
              gif={media.gif}
              poster={ring.profile_image_url}
              playing={playing}
            />
          ) : null
        }
      />
      <Text
        style={[
          styles.label,
          STORY_LEGACY_SIZES
            ? null
            : // Names keep the room they have in the app, also under a smaller ring.
              {width: sizes.label, maxWidth: sizes.label},
        ]}
        numberOfLines={STORY_LEGACY_SIZES ? 1 : 2}>
        {ring.display_name || 'משתמש'}
      </Text>
    </TouchableOpacity>
  );
});

/**
 * Story rings: same gold gradient ring as ProfileAvatar; tap opens viewer.
 * Always LTR scroll (left → right), independent of app RTL.
 */
const HomeStoryStrip = ({
  rings = [],
  onRingPress,
  loading = false,
  /** Home drawn smaller in a short browser window (utils/homeFit). */
  homeScale = 1,
  ringScale = 1,
  closedGaps = 0,
}) => {
  const {width: windowWidth} = useWindowDimensions();
  const screenWidth = windowWidth / homeScale;
  const sizes = useMemo(
    () => ({
      ...storySizes(screenWidth, homeScale, ringScale),
      labelGap: styles.item.gap - 6 * closedGaps,
    }),
    [screenWidth, homeScale, ringScale, closedGaps],
  );
  const [visibleIds, setVisibleIds] = useState(() => new Set());
  const onViewableItemsChanged = useRef(({viewableItems}) => {
    setVisibleIds(
      new Set(viewableItems.map(entry => String(entry?.item?.subscription_id || ''))),
    );
  }).current;
  const viewabilityConfig = useRef({itemVisiblePercentThreshold: 40}).current;

  const renderItem = useCallback(
    ({item}) => {
      const id = String(item?.subscription_id || '');
      const playing = visibleIds.size === 0 || visibleIds.has(id);
      return (
        <View style={rtlUnwrapStyle}>
          <StoryRingItem
            ring={item}
            onRingPress={onRingPress}
            playing={playing}
            sizes={sizes}
          />
        </View>
      );
    },
    [onRingPress, visibleIds, sizes],
  );

  const keyExtractor = useCallback(item => String(item.subscription_id), []);

  if (loading && rings.length === 0) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator color={PROFILE_RING_COLORS[1]} />
      </View>
    );
  }

  if (!loading && rings.length === 0) {
    return null;
  }

  return (
    <View style={styles.stripWrap}>
      <FlatList
        data={rings}
        horizontal
        inverted={false}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        showsHorizontalScrollIndicator={false}
        nestedScrollEnabled={Platform.OS === 'android'}
        initialNumToRender={8}
        maxToRenderPerBatch={10}
        windowSize={7}
        style={[styles.list, rtlUnwrapStyle]}
        contentContainerStyle={[styles.row, {paddingHorizontal: sizes.edge}]}
        viewabilityConfig={viewabilityConfig}
        onViewableItemsChanged={onViewableItemsChanged}
        ItemSeparatorComponent={() => <View style={{width: sizes.spacing}} />}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  stripWrap: {
    width: '100%',
    alignSelf: 'stretch',
    // Web: CSS direction is enough. Native uses scaleX unwrap above.
    ...(Platform.OS === 'web' ? {direction: 'ltr'} : null),
  },
  list: {
    width: '100%',
    ...(Platform.OS === 'web' ? {direction: 'ltr'} : null),
  },
  // NOTE: no `flex: 1` here — pinning the content container to the viewport
  // width made the strip unscrollable (5+ rings were unreachable).
  row: {
    paddingHorizontal: 20,
    // Top-align so a two-line name grows downward and the ring stays put.
    alignItems: STORY_LEGACY_SIZES ? 'center' : 'flex-start',
    paddingVertical: 4,
    flexGrow: 1,
    ...(Platform.OS === 'web' ? {direction: 'ltr'} : null),
  },
  separator: {
    width: ITEM_SPACING,
  },
  item: {
    width: OUTER,
    alignItems: 'center',
    gap: STORY_LEGACY_SIZES ? 6 : 12,
  },
  label: {
    color: '#fff',
    textAlign: 'center',
    ...(STORY_LEGACY_SIZES
      ? {fontSize: 11, width: OUTER + 8}
      : {fontSize: 14, lineHeight: 16, letterSpacing: 0.14, width: OUTER}),
    fontFamily: 'Rubik-Regular',
  },
  videoFill: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  loadingWrap: {
    justifyContent: 'center',
    paddingHorizontal: 20,
    minHeight: OUTER,
  },
});

export default memo(HomeStoryStrip);
