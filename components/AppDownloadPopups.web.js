import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Image,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {LinearGradient} from 'expo-linear-gradient';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {track} from '../utils/analytics';
import {
  ANDROID_APP_URL,
  IPHONE_APP_URL,
  isInstalledToHomeScreen,
  isIphone,
} from '../utils/appDownload';

/** Time on the site before the first popup, and from closing one to the next. */
const FIRST_AFTER_MS = 12000;
const NEXT_AFTER_MS = 60000;
/** Another window is open or the visitor is typing: try again shortly. */
const RETRY_MS = 3000;
/** Which popup comes next; kept between visits so each one is different. */
const NEXT_POPUP_KEY = 'pi_app_popup_next_v1';

const CARD = '#1E1D27';
const CARD_CLEAR = 'rgba(30,29,39,0)';
const HERO_HEIGHT = 216;

const POPUPS = [
  {
    id: 'full_experience',
    title: 'לחוויה המלאה של פאי',
    body: 'מסך מלא, התראות בזמן אמת, שמירה ועוד…',
    image: require('../assets/onbording/slide-1.jpg'),
    imageStyle: {height: 232, bottom: -8},
  },
  {
    id: 'full_screen',
    title: 'דירות נראות טוב יותר במסך מלא',
    body: 'בלי שורת כתובת ובלי הפרעות. רק אתם והדירה.',
    image: require('../assets/onbording/slide-9.jpg'),
    imageStyle: {height: 500, top: 20},
    fade: true,
  },
  {
    id: 'alerts',
    title: 'הדירה הבאה לא מחכה',
    body: 'באפליקציה מקבלים התראה בזמן אמת כשעולה נכס שמתאים לכם.',
    alerts: ['דירה חדשה שמתאימה לחיפוש שלכם', 'קיבלתם הודעה חדשה בפאי צ׳אט'],
  },
  {
    id: 'saved',
    title: 'אהבתם דירה? שמרו אותה',
    body: 'כל הנכסים ששמרתם מחכים לכם באפליקציה, במקום אחד.',
    image: require('../assets/onbording/slide-9.jpg'),
    imageStyle: {height: 700, top: -120},
    fade: true,
    heart: true,
  },
  {
    id: 'chat',
    title: 'כל השיחות במקום אחד',
    body: 'מדברים ישירות עם המפרסם בפאי צ׳אט, וממשיכים מאיפה שעצרתם.',
    image: require('../assets/onbording/slide-8.jpg'),
    imageStyle: {height: 560, top: 16},
    fade: true,
  },
];

const IPHONE_STEPS = [
  {icon: 'export-variant', text: 'פותחים את האתר בספארי ולוחצים על כפתור השיתוף'},
  {icon: 'plus-box-outline', text: 'בוחרים "הוספה למסך הבית"'},
  {icon: 'check', text: 'לוחצים "הוספה", ופאי נפתח במסך מלא'},
];

const isBusy = () => {
  if (document.hidden) return true;
  const focused = document.activeElement;
  if (focused && /^(INPUT|TEXTAREA)$/.test(focused.tagName)) return true;
  return Boolean(document.querySelector('[role="dialog"]'));
};

function GoldButton({label, onPress}) {
  return (
    <TouchableOpacity
      style={styles.button}
      activeOpacity={0.85}
      onPress={onPress}
      accessibilityRole="button">
      <LinearGradient
        pointerEvents="none"
        colors={['#FEE787', '#BD9947', '#9C6522']}
        locations={[0.0456, 0.5076, 0.8831]}
        start={{x: 0.51, y: -0.15}}
        end={{x: 0.49, y: 1.15}}
        style={StyleSheet.absoluteFill}
      />
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
  );
}

function Hero({popup}) {
  return (
    <View style={styles.hero} aria-hidden>
      {popup.image ? (
        <Image
          source={popup.image}
          style={[styles.heroImage, popup.imageStyle]}
          resizeMode="contain"
        />
      ) : null}
      {popup.alerts ? (
        <View style={styles.alerts}>
          {popup.alerts.map((text, i) => (
            <View key={text} style={[styles.alert, i > 0 && styles.alertBehind]}>
              <Image
                source={require('../assets/icon.png')}
                style={styles.alertIcon}
              />
              <View style={styles.alertTexts}>
                <Text style={styles.alertApp}>פאי 2701</Text>
                <Text style={styles.alertText}>{text}</Text>
              </View>
              <Text style={styles.alertTime}>עכשיו</Text>
            </View>
          ))}
        </View>
      ) : null}
      {popup.fade ? (
        <LinearGradient
          pointerEvents="none"
          colors={[CARD_CLEAR, CARD]}
          style={styles.heroFade}
        />
      ) : null}
      {popup.heart ? (
        <View style={styles.heart}>
          <MaterialCommunityIcons name="heart" size={34} color="#FFC40A" />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Invites phone website visitors to get the app: five popups in turn, coming
 * back for as long as they browse. `active` is false on screens where a popup
 * would interrupt something (sign-up, publishing, chat).
 */
export default function AppDownloadPopups({active}) {
  const insets = useSafeAreaInsets();
  const {width, height} = useWindowDimensions();
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  const nextRef = useRef(0);
  const [visible, setVisible] = useState(false);
  const [showSteps, setShowSteps] = useState(false);
  /** They went to get the app: no more popups on this visit. */
  const [done, setDone] = useState(isInstalledToHomeScreen);
  const dueAtRef = useRef(Date.now() + FIRST_AFTER_MS);

  useEffect(() => {
    AsyncStorage.getItem(NEXT_POPUP_KEY)
      .then(saved => {
        nextRef.current = (Number(saved) || 0) % POPUPS.length;
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!active || done || visible || !ready) return undefined;
    let timer;
    const tryToShow = () => {
      if (isBusy()) {
        timer = setTimeout(tryToShow, RETRY_MS);
        return;
      }
      const current = nextRef.current;
      nextRef.current = (current + 1) % POPUPS.length;
      setIndex(current);
      setVisible(true);
      track('app_popup_shown', {popup: POPUPS[current].id});
      AsyncStorage.setItem(NEXT_POPUP_KEY, String(nextRef.current)).catch(
        () => {},
      );
    };
    // At least a moment on the screen they just reached.
    const wait = Math.max(dueAtRef.current - Date.now(), RETRY_MS);
    timer = setTimeout(tryToShow, wait);
    return () => clearTimeout(timer);
  }, [active, done, visible, ready]);

  const close = useCallback(() => {
    dueAtRef.current = Date.now() + NEXT_AFTER_MS;
    setVisible(false);
    if (showSteps) setDone(true);
  }, [showSteps]);

  const getTheApp = () => {
    track('app_popup_download', {popup: POPUPS[index].id});
    const url = isIphone() ? IPHONE_APP_URL : ANDROID_APP_URL;
    if (!url) {
      setShowSteps(true);
      return;
    }
    setVisible(false);
    setDone(true);
    Linking.openURL(new URL(url, window.location.origin).href);
  };

  const popup = POPUPS[index];
  // A phone on its side has no room for the picture.
  const showHero = height > width && height > 480;

  return (
    <Modal
      visible={visible && active}
      transparent
      animationType="slide"
      onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          aria-hidden
          tabIndex={-1}
        />
        <View style={[styles.card, {paddingBottom: insets.bottom + 14}]}>
          {showSteps ? (
            <>
              <Text style={[styles.title, styles.stepsTitle]}>
                האפליקציה לאייפון בדרך
              </Text>
              <Text style={styles.body}>
                בינתיים אפשר להוסיף את פאי למסך הבית ולגלוש במסך מלא:
              </Text>
              <View style={styles.steps}>
                {IPHONE_STEPS.map(({icon, text}) => (
                  <View key={text} style={styles.step}>
                    <View style={styles.stepIcon}>
                      <MaterialCommunityIcons
                        name={icon}
                        size={22}
                        color="#FEE787"
                      />
                    </View>
                    <Text style={styles.stepText}>{text}</Text>
                  </View>
                ))}
              </View>
              <GoldButton label="הבנתי" onPress={close} />
            </>
          ) : (
            <>
              {showHero ? <Hero popup={popup} /> : <View style={styles.noHero} />}
              <Text style={styles.title}>{popup.title}</Text>
              <Text style={styles.body}>{popup.body}</Text>
              <GoldButton label="הורידו את האפליקציה" onPress={getTheApp} />
              <TouchableOpacity
                style={styles.stay}
                onPress={close}
                accessibilityRole="button">
                <Text style={styles.stayText}>להמשיך באתר</Text>
              </TouchableOpacity>
            </>
          )}
          <TouchableOpacity
            style={styles.close}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="סגירה">
            <MaterialCommunityIcons name="close" size={22} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: CARD,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: 'rgba(254,231,135,0.35)',
    paddingHorizontal: 24,
    alignItems: 'center',
    overflow: 'hidden',
  },
  hero: {
    alignSelf: 'stretch',
    height: HERO_HEIGHT,
    marginBottom: 16,
    alignItems: 'center',
    overflow: 'hidden',
  },
  noHero: {height: 32},
  heroImage: {position: 'absolute', aspectRatio: 1336 / 2112},
  heroFade: {position: 'absolute', left: 0, right: 0, bottom: 0, height: 72},
  heart: {
    position: 'absolute',
    bottom: 12,
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#2B2A39',
    borderWidth: 1,
    borderColor: 'rgba(254,231,135,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alerts: {alignSelf: 'stretch', paddingTop: 62, gap: 10},
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    backgroundColor: '#34333F',
  },
  alertBehind: {marginHorizontal: 12, opacity: 0.6},
  alertIcon: {width: 40, height: 40, borderRadius: 10},
  alertTexts: {flex: 1, alignItems: 'flex-start'},
  alertApp: {color: '#fff', fontSize: 14, fontFamily: 'Rubik-Medium'},
  alertText: {color: '#D2D0DC', fontSize: 14, fontFamily: 'Rubik-Regular'},
  alertTime: {
    alignSelf: 'flex-start',
    color: '#A5A3B3',
    fontSize: 12,
    fontFamily: 'Rubik-Regular',
  },
  title: {
    color: '#fff',
    fontSize: 24,
    lineHeight: 30,
    fontFamily: 'Rubik-Medium',
    textAlign: 'center',
  },
  body: {
    color: '#D2D0DC',
    fontSize: 16,
    lineHeight: 23,
    fontFamily: 'Rubik-Regular',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
    maxWidth: 320,
  },
  button: {
    alignSelf: 'stretch',
    height: 50,
    borderRadius: 25,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {color: '#1E1D27', fontSize: 18, fontFamily: 'Rubik-Medium'},
  stay: {
    height: 44,
    paddingHorizontal: 20,
    marginTop: 4,
    justifyContent: 'center',
  },
  stayText: {color: '#D2D0DC', fontSize: 15, fontFamily: 'Rubik-Regular'},
  close: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepsTitle: {marginTop: 48},
  steps: {alignSelf: 'stretch', gap: 12, marginBottom: 24},
  step: {flexDirection: 'row', alignItems: 'center', gap: 12},
  stepIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#2B2A39',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: {
    flex: 1,
    color: '#fff',
    fontSize: 16,
    lineHeight: 22,
    fontFamily: 'Rubik-Regular',
    textAlign: 'left',
  },
});
