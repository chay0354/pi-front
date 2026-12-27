import React, {useEffect, useState} from 'react';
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

/** About PI 2701. Opened from the "pi" promo video on Home. */
const SUPPORT_EMAIL = 'info@pi2701.co.il';
const LOGO = require('../assets/homeLogo.png');
const LOGO_RATIO = 560 / 528;
const GOLD = '#F5D77A';
/** Android takes the direction from the first letter; RLM keeps it Hebrew. */
const RLM = '\u200F';

const FEATURES = [
  {
    icon: 'home-city-outline',
    title: 'כל הנדל״ן במקום אחד',
    text: 'דירות, משרדים, מסחר, קרקעות, יוקרה, נופש ודירות שותפים.',
  },
  {
    icon: 'office-building-outline',
    title: 'פרויקטים חדשים',
    text: 'סרטונים ופרטים על פרויקטים ישירות מהחברות שבונות אותם.',
  },
  {
    icon: 'magnify',
    title: 'חיפוש חכם עם Pi AI',
    text: 'כותבים במילים שלכם מה אתם מחפשים ומקבלים מודעות מתאימות.',
  },
  {
    icon: 'account-star-outline',
    title: 'בעלי מקצוע',
    text: 'מתווכים, עורכי דין, שמאים, אדריכלים ועוד, עם דירוגים.',
  },
  {
    icon: 'chat-outline',
    title: 'צ׳אט פאי',
    text: 'מדברים ישירות עם המפרסמים ועם בעלי המקצוע.',
  },
  {
    icon: 'plus-box-outline',
    title: 'פרסום מודעות',
    text: 'מעלים סרטון או תמונות והמודעה מופיעה בפיד.',
  },
];

const PromoVideo = ({uri, posterUri, width}) => {
  const player = useVideoPlayer({uri}, p => {
    p.loop = true;
    p.muted = false;
    try {
      p.bufferOptions = {
        preferredForwardBufferDuration: 2,
        waitsToMinimizeStalling: false,
      };
    } catch (_) {}
    p.play();
  });
  const [showPoster, setShowPoster] = useState(true);
  useEffect(() => {
    const sub = player.addListener('playingChange', ({isPlaying}) => {
      if (isPlaying) setShowPoster(false);
    });
    if (Platform.OS !== 'web') return () => sub.remove();
    // Browsers: play() before the <video> is on the page does nothing, and
    // sound may be refused. Try with sound, then muted.
    player.play();
    const timer = setTimeout(() => {
      if (player.playing) return;
      player.muted = true;
      player.play();
    }, 1500);
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [player]);
  return (
    <View style={[styles.videoFrame, {width, height: (width * 9) / 16}]}>
      <VideoView
        player={player}
        style={styles.video}
        contentFit="cover"
        nativeControls
        allowsFullscreen
      />
      {showPoster && posterUri ? (
        <Image
          source={{uri: posterUri}}
          style={[StyleSheet.absoluteFill, styles.poster]}
          resizeMode="cover"
        />
      ) : null}
    </View>
  );
};

const PiInfoScreen = ({listing, onClose, onOpenProjects}) => {
  const insets = useSafeAreaInsets();
  const {width: windowWidth} = useWindowDimensions();
  const contentWidth = Math.min(windowWidth - 40, 420);
  const videoUri = listing?.video_url ? String(listing.video_url) : null;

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
          style={{width: 104, height: 104 / LOGO_RATIO}}
          resizeMode="contain"
          accessibilityLabel="פאי 2701"
        />

        {videoUri ? (
          <PromoVideo
            uri={videoUri}
            posterUri={listing?.main_image_url || null}
            width={contentWidth}
          />
        ) : null}

        <View style={{width: contentWidth}}>
          <Text style={styles.title} accessibilityRole="header">
            הכירו את פאי 2701
          </Text>
          <Text style={styles.body}>
            {RLM}הרשת החברתית של עולם הנדל״ן. מחפשים, מפרסמים ומתחברים לאנשים
            הנכונים, הכול באפליקציה אחת.
          </Text>
        </View>

        <View style={[styles.features, {width: contentWidth}]}>
          {FEATURES.map(item => (
            <View key={item.icon} style={styles.feature}>
              <MaterialCommunityIcons name={item.icon} size={26} color={GOLD} />
              <View style={styles.featureText}>
                <Text style={styles.featureTitle}>{RLM + item.title}</Text>
                <Text style={styles.featureBody}>{RLM + item.text}</Text>
              </View>
            </View>
          ))}
        </View>

        <TouchableOpacity
          activeOpacity={0.88}
          onPress={onOpenProjects}
          style={[styles.ctaWrap, {width: contentWidth}]}
          accessibilityRole="button"
          accessibilityLabel="לכל הפרויקטים">
          <LinearGradient
            colors={['#FBE9A6', '#F5D77A', '#D9AE45']}
            start={{x: 1, y: 0}}
            end={{x: 0, y: 1}}
            style={styles.cta}>
            <Text style={styles.ctaText}>לכל הפרויקטים</Text>
          </LinearGradient>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => {})}
          hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}
          accessibilityRole="link"
          accessibilityLabel={`שליחת מייל אל ${SUPPORT_EMAIL}`}>
          <Text style={styles.mail}>{SUPPORT_EMAIL}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#1E1D27'},
  topBar: {paddingHorizontal: 16, paddingBottom: 4, alignItems: 'flex-start'},
  backButton: {width: 40, height: 40, justifyContent: 'center'},
  scroll: {flex: 1},
  content: {alignItems: 'center', paddingHorizontal: 20, gap: 24},
  videoFrame: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  // Explicit size: a browser's <video> ignores absoluteFill and shows its own.
  video: {width: '100%', height: '100%'},
  poster: {pointerEvents: 'none'},
  title: {
    fontSize: 24,
    fontFamily: 'Rubik-SemiBold',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 10,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: 'Rubik-Regular',
    color: 'rgba(255,255,255,0.82)',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  features: {gap: 18},
  feature: {flexDirection: 'row', alignItems: 'flex-start', gap: 14},
  featureText: {flex: 1, alignItems: 'flex-start'},
  featureTitle: {
    fontSize: 17,
    fontFamily: 'Rubik-Medium',
    color: '#FFFFFF',
    writingDirection: 'rtl',
  },
  featureBody: {
    marginTop: 2,
    fontSize: 15,
    lineHeight: 22,
    fontFamily: 'Rubik-Regular',
    color: 'rgba(255,255,255,0.75)',
    writingDirection: 'rtl',
  },
  ctaWrap: {borderRadius: 1000, overflow: 'hidden', marginTop: 4},
  cta: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 1000,
  },
  ctaText: {fontSize: 20, fontFamily: 'Rubik-Medium', color: '#1E1D27'},
  mail: {
    fontSize: 15,
    fontFamily: 'Rubik-Regular',
    color: 'rgba(255,255,255,0.75)',
    textDecorationLine: 'underline',
  },
});

export default PiInfoScreen;
