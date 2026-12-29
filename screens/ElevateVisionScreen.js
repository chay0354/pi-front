import React, {useEffect, useRef, useState} from 'react';
import {
  View,
  ScrollView,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Platform,
  useWindowDimensions,
} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useVideoPlayer, VideoView} from 'expo-video';
import StreamTour from '../components/StreamTour';
import {
  ELEVATE_PROMO_FALLBACK_URL,
  ELEVATE_PROMO_HLS_URL,
  ELEVATE_PROMO_POSTER_URL,
  ELEVATE_PROMO_VIDEO_URL,
} from '../utils/elevatePromo';

/** Partner page: Elevate Vision (virtual tours). Opened from the Settings menu. */
export const ELEVATE_VISION_URL = 'https://elevatevision.co.il/he/#contact';
/** Sample tour, "Three Towers": streamed live. Same link as pi-web/src/partners/elevateVision.js. */
const SAMPLE_TOUR_URL = 'https://share.streampixel.io/6b328b673021efdb2b8ba046';
const SAMPLE_TOUR_COVER = require('../assets/elevatevision/three-towers.jpg');

const LOGO = require('../assets/elevatevision/logo_white.png');
const LOGO_RATIO = 444 / 153;

const PromoVideo = ({uri, width, paused}) => {
  const player = useVideoPlayer({uri}, p => {
    p.loop = true;
    p.muted = false; // owner: opens with sound
    // Start as soon as a little is buffered instead of waiting to avoid stalls.
    try {
      p.bufferOptions = {
        preferredForwardBufferDuration: 2,
        waitsToMinimizeStalling: false,
      };
    } catch (_) {}
    p.play();
  });
  const [showPoster, setShowPoster] = useState(true);
  const pausedRef = useRef(false);
  const triedFallbackRef = useRef(false);
  useEffect(() => {
    const statusSub = player.addListener('statusChange', ({status}) => {
      if (status !== 'error') return;
      if (triedFallbackRef.current) return;
      triedFallbackRef.current = true;
      try {
        player.replace({uri: ELEVATE_PROMO_FALLBACK_URL});
        player.play();
      } catch (_) {}
    });
    const playingSub = player.addListener('playingChange', ({isPlaying}) => {
      if (isPlaying) setShowPoster(false);
    });
    let timer;
    if (Platform.OS === 'web') {
      // Browsers: play() before the <video> is on the page does nothing, and
      // sound may be refused. Try with sound, then muted.
      player.play();
      timer = setTimeout(() => {
        if (player.playing || pausedRef.current) return;
        player.muted = true;
        player.play();
      }, 1500);
    }
    return () => {
      clearTimeout(timer);
      statusSub.remove();
      playingSub.remove();
    };
  }, [player]);
  // The promo has sound; it must not play under the tour.
  useEffect(() => {
    pausedRef.current = paused;
    if (paused) player.pause();
  }, [paused, player]);
  return (
    <View style={[styles.videoFrame, {width, height: (width * 9) / 16}]}>
      <VideoView
        player={player}
        style={styles.video}
        contentFit="cover"
        nativeControls
        allowsFullscreen
      />
      {showPoster ? (
        <Image
          source={{uri: ELEVATE_PROMO_POSTER_URL}}
          style={[StyleSheet.absoluteFill, styles.poster]}
          resizeMode="cover"
        />
      ) : null}
    </View>
  );
};

const ElevateVisionScreen = ({onClose}) => {
  const insets = useSafeAreaInsets();
  const {width: windowWidth} = useWindowDimensions();
  const contentWidth = Math.min(windowWidth - 40, 420);
  const [tourOpened, setTourOpened] = useState(false);
  const logoWidth = Math.round(Math.min(contentWidth * 0.5, 190));

  return (
    <View style={styles.container}>
      <View style={[styles.topBar, {paddingTop: insets.top + 8}]}>
        <TouchableOpacity
          onPress={onClose}
          style={styles.backButton}
          hitSlop={{top: 20, bottom: 20, left: 20, right: 20}}
          accessibilityRole="button"
          accessibilityLabel="חזרה">
          <MaterialCommunityIcons name="chevron-left" size={28} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          {paddingBottom: Math.max(insets.bottom, 16) + 32},
        ]}>
        <Image
          source={LOGO}
          style={{width: logoWidth, height: logoWidth / LOGO_RATIO}}
          resizeMode="contain"
          accessibilityLabel="Elevate Vision"
        />

        <PromoVideo uri={
              Platform.OS === 'web' ? ELEVATE_PROMO_VIDEO_URL : ELEVATE_PROMO_HLS_URL
            } width={contentWidth} paused={tourOpened} />

        <View style={[styles.textBlock, {width: contentWidth}]}>
          <Text style={styles.title}>סיור וירטואלי לנכס שלכם</Text>
          <Text style={styles.body}>
            {/* Android takes the direction from the first letter; RLM keeps it Hebrew. */}
            {'\u200F'}Elevate Vision מפיקה סיורים וירטואליים והדמיות מתקדמות לנדל״ן. הלקוחות
            שלכם מטיילים בנכס מכל מקום ובכל שעה, מרגישים את החללים ומגיעים לפגישה
            כשהם כבר יודעים מה הם רוצים.
          </Text>
        </View>

        <View style={styles.tourBlock}>
          <Text style={styles.title}>סיור לדוגמה</Text>
          <StreamTour
            url={SAMPLE_TOUR_URL}
            cover={SAMPLE_TOUR_COVER}
            title="סיור לדוגמה"
            width={contentWidth}
            onOpen={() => setTourOpened(true)}
          />
        </View>

        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() => Linking.openURL(ELEVATE_VISION_URL).catch(() => {})}
          style={[styles.ctaWrap, {width: contentWidth}]}
          accessibilityRole="link"
          accessibilityLabel="לסיור וירטואלי">
          <LinearGradient
            colors={['#9BDCF7', '#5DA9D6', '#3A7DB1']}
            start={{x: 1, y: 0}}
            end={{x: 0, y: 1}}
            style={styles.cta}>
            <Text style={styles.ctaText}>לסיור וירטואלי</Text>
          </LinearGradient>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#000000'},
  topBar: {paddingHorizontal: 16, paddingBottom: 4, alignItems: 'flex-start'},
  backButton: {width: 40, height: 40, justifyContent: 'center'},
  scroll: {flex: 1},
  content: {alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, gap: 24},
  videoFrame: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  video: {width: '100%', height: '100%'},
  poster: {pointerEvents: 'none'},
  textBlock: {gap: 12},
  tourBlock: {gap: 16, alignItems: 'center'},
  title: {
    fontSize: 22,
    fontFamily: 'Rubik-SemiBold',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: 'Rubik-Regular',
    color: 'rgba(255,255,255,0.82)',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  ctaWrap: {borderRadius: 1000, overflow: 'hidden', marginTop: 4},
  cta: {height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 1000},
  ctaText: {fontSize: 20, fontFamily: 'Rubik-Medium', color: '#FFFFFF'},
});

export default ElevateVisionScreen;
