import React, {useEffect, useRef} from 'react';
import {
  View,
  ScrollView,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Linking,
  useWindowDimensions,
} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useVideoPlayer, VideoView} from 'expo-video';

/** Partner page: Elevate Vision (virtual tours). Opened from the Settings menu. */
export const ELEVATE_VISION_URL = 'https://elevatevision.co.il/he/#contact';
/**
 * Promo video: 960p H.264 copy (14 MB, faststart) of the partner's video, kept on
 * the pi-front `media-assets` branch and served by the jsDelivr CDN (video/mp4,
 * range requests). Pinned to the commit so the CDN cache never goes stale.
 */
export const ELEVATE_VISION_VIDEO_URL =
  'https://cdn.jsdelivr.net/gh/chay0354/pi-front@932451b81c912d5cb59b7f514ab5204722ad7248/elevatevision/promo.mp4';

/** Same file straight from GitHub, if the CDN fails. */
export const ELEVATE_VISION_VIDEO_FALLBACK_URL =
  'https://raw.githubusercontent.com/chay0354/pi-front/media-assets/elevatevision/promo.mp4';

const LOGO = require('../assets/elevatevision/logo_white.png');
const LOGO_RATIO = 444 / 153;

const PromoVideo = ({uri, width}) => {
  const player = useVideoPlayer({uri}, p => {
    p.loop = true;
    p.muted = false; // owner: opens with sound
    p.play();
  });
  const triedFallbackRef = useRef(false);
  useEffect(() => {
    const sub = player.addListener('statusChange', ({status}) => {
      if (status === 'error' && !triedFallbackRef.current) {
        triedFallbackRef.current = true;
        try {
          player.replace({uri: ELEVATE_VISION_VIDEO_FALLBACK_URL});
          player.play();
        } catch (_) {}
      }
    });
    return () => sub.remove();
  }, [player]);
  return (
    <View style={[styles.videoFrame, {width, height: (width * 9) / 16}]}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        nativeControls
        allowsFullscreen
      />
    </View>
  );
};

const ElevateVisionScreen = ({onClose}) => {
  const insets = useSafeAreaInsets();
  const {width: windowWidth} = useWindowDimensions();
  const contentWidth = Math.min(windowWidth - 40, 420);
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

        {ELEVATE_VISION_VIDEO_URL ? (
          <PromoVideo uri={ELEVATE_VISION_VIDEO_URL} width={contentWidth} />
        ) : null}

        <View style={[styles.textBlock, {width: contentWidth}]}>
          <Text style={styles.title}>סיור וירטואלי לנכס שלכם</Text>
          <Text style={styles.body}>
            Elevate Vision מפיקה סיורים וירטואליים והדמיות מתקדמות לנדל״ן. הלקוחות
            שלכם מטיילים בנכס מכל מקום ובכל שעה, מרגישים את החללים ומגיעים לפגישה
            כשהם כבר יודעים מה הם רוצים.
          </Text>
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
  textBlock: {gap: 12},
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
