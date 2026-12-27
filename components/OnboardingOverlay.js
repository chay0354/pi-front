import React, {useState} from 'react';
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  I18nManager,
  useWindowDimensions,
} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

/** Figma "Onboarding" frames are 414 wide; the illustration area is 334x528. */
const DESIGN_WIDTH = 414;
const ILLUSTRATION_RATIO = 334 / 528;
/** Keeps the layout phone-sized on tablets. */
const MAX_SCALE = 1.25;

const SLIDES = [
  {
    image: require('../assets/onbording/slide-1.jpg'),
    title: 'ברוכים הבאים לפאי',
    body: 'הרשת החברתית של עולם הנדל״ן,\nשבה תוכלו לפרסם ולחפש נכסים.',
  },
  {
    image: require('../assets/onbording/slide-2.jpg'),
    title: 'מגוון אפשרויות לפרסום',
    body: 'דירות, משרדים, נדל”ן מסחרי, נופש, קרקעות\nועוד. הכל במקום אחד, בקלות ובמהירות.',
  },
  {
    image: require('../assets/onbording/slide-3.jpg'),
    title: 'בחרו ומצאו',
    body: 'חיפוש ממוקד לפי תחומים - בחרו קטגוריה\nספציפית וגלו את כל המודעות באותו תחום.',
  },
  {
    image: require('../assets/onbording/slide-4.jpg'),
    title: 'פרויקטים חדשים',
    body: 'מחפשים את הדירה החדשה שלכם מחברה?\nכאן תוכלו לצפות בכל הפרויקטים שמשווקים בארץ.',
  },
  {
    image: require('../assets/onbording/slide-5.jpg'),
    title: 'לחצו לכל הפרויקטים',
    body: "מחפשים עוד פרויקטים? לחצו על 'חפשו עוד'\nוגלו את כל הפרויקטים החדשים.",
  },
  {
    image: require('../assets/onbording/slide-6.jpg'),
    title: 'בעלי מקצוע בתחום הנדל״ן',
    body: 'מחפשים אנשי מקצוע בתחום הנדל״ן? תוכלו לחפש ולראות דירוגים על בעלי מקצוע מובילים בתחום.',
  },
  {
    image: require('../assets/onbording/slide-7.jpg'),
    title: 'חפשו עוד מקצוענים',
    body: "רוצים לגלות עוד מקצוענים בתחום הנדל״ן?\nלחצו על 'חפשו עוד'.",
  },
  {
    image: require('../assets/onbording/slide-8.jpg'),
    title: 'צ׳אט פאי',
    body: 'התחברו למפרסמים, מתווכים ומקצוענים בתחום הנדל”ן. שלחו הודעות וצרו קשרים עסקיים בקלות.',
  },
  {
    image: require('../assets/onbording/slide-9.jpg'),
    title: 'דירות',
    body: 'זרימה אינסופית של נכסים - גללו דרך\nמודעות של דירות ופרויקטים חדשים.',
  },
  {
    image: require('../assets/onbording/slide-10.jpg'),
    title: 'חפשו חופשה בBNB',
    body: 'מגוון בלתי נגמר של נופש ואירוח -\nגללו בין דירות, יחידות נופש, בקתות ועוד.',
  },
  {
    image: require('../assets/onbording/slide-11.jpg'),
    title: 'שותפים',
    body: 'רשת רחבה של דירות שותפים - גלו אפשרויות להצטרפות לדירה או לחיפוש שותפים חדשים.',
  },
  {
    image: require('../assets/onbording/slide-12.jpg'),
    title: 'משפיענים בתחום הנדל״ן',
    body: 'הבמה המושלמת למשפיענים לשתף את הידע שלהם, לפרסם תוכן מקצועי ולהגיע לקהל רחב.',
  },
];

const OnboardingFlow = ({onComplete}) => {
  const [index, setIndex] = useState(0);
  const {width} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scale = Math.min(width / DESIGN_WIDTH, MAX_SCALE);
  const styles = getStyles(scale);

  const isLast = index === SLIDES.length - 1;
  const {title, body} = SLIDES[index];

  const finish = () => onComplete?.();
  const handleNext = () => (isLast ? finish() : setIndex(index + 1));

  // The design's dots run from the physical left, also in Hebrew.
  const dots = SLIDES.map((_, i) => i);
  if (I18nManager.isRTL) dots.reverse();

  return (
    <View
      style={[
        styles.overlay,
        {paddingTop: insets.top, paddingBottom: insets.bottom},
      ]}>
      <View style={styles.illustrationArea}>
        {SLIDES.map(({image}, i) =>
          // The next picture is decoded ahead, so moving on doesn't flash.
          i === index || i === index + 1 ? (
            <Image
              key={i}
              source={image}
              style={[styles.illustration, i !== index && styles.hidden]}
              resizeMode="contain"
              fadeDuration={0}
              accessible={false}
            />
          ) : null,
        )}
      </View>

      <View style={styles.dots}>
        {dots.map(i => (
          <View key={i} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>

      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>

      <TouchableOpacity
        style={styles.button}
        onPress={handleNext}
        activeOpacity={0.85}
        accessibilityRole="button">
        <LinearGradient
          pointerEvents="none"
          colors={['#FEE787', '#BD9947', '#9C6522']}
          locations={[0.0456, 0.5076, 0.8831]}
          start={{x: 0.51, y: -0.15}}
          end={{x: 0.49, y: 1.15}}
          style={StyleSheet.absoluteFill}
        />
        <Text style={styles.buttonText}>{isLast ? 'לאפליקציה' : 'הבא'}</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[
          styles.skip,
          {top: insets.top},
          I18nManager.isRTL ? {left: 0} : {right: 0},
        ]}
        onPress={finish}
        accessibilityRole="button">
        <Text style={styles.skipText}>דלג</Text>
      </TouchableOpacity>
    </View>
  );
};

let cachedScale;
let cachedStyles;
/** Sizes below are the Figma numbers; `s` fits them to the phone's width. */
const getStyles = scale => {
  if (cachedScale === scale) return cachedStyles;
  const s = n => n * scale;
  cachedScale = scale;
  cachedStyles = StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: '#1E1D27',
      zIndex: 10000,
      alignItems: 'center',
    },
    illustrationArea: {
      flex: 1,
      width: '100%',
      minHeight: 0,
      marginTop: s(44),
      marginBottom: s(20),
      alignItems: 'center',
      justifyContent: 'center',
    },
    illustration: {
      position: 'absolute',
      height: '100%',
      maxHeight: s(528),
      aspectRatio: ILLUSTRATION_RATIO,
    },
    hidden: {
      opacity: 0,
    },
    dots: {
      flexDirection: 'row',
      gap: s(8),
    },
    dot: {
      width: s(6),
      height: s(6),
      borderRadius: s(3),
      backgroundColor: '#78777D',
    },
    dotActive: {
      backgroundColor: '#FFC94C',
    },
    title: {
      marginTop: s(25),
      width: s(366),
      fontFamily: 'Rubik-SemiBold',
      fontSize: s(32),
      lineHeight: s(37),
      color: '#F7F3E6',
      textAlign: 'center',
      writingDirection: 'rtl',
    },
    body: {
      marginTop: s(12),
      width: s(366),
      minHeight: s(44),
      fontFamily: 'Rubik-Regular',
      fontSize: s(18),
      lineHeight: s(22),
      color: '#FFFFFF',
      textAlign: 'center',
      writingDirection: 'rtl',
    },
    button: {
      marginTop: s(30),
      marginBottom: s(28),
      width: s(210),
      height: s(44),
      borderRadius: s(22),
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: {
      fontFamily: 'Rubik-Medium',
      fontSize: s(20),
      letterSpacing: s(0.2),
      color: '#1E1D27',
    },
    skip: {
      position: 'absolute',
      paddingTop: s(16),
      paddingBottom: s(12),
      paddingHorizontal: s(24),
    },
    skipText: {
      fontFamily: 'Rubik-Regular',
      fontSize: s(18),
      lineHeight: s(22),
      color: '#FFFFFF',
      textDecorationLine: 'underline',
    },
  });
  return cachedStyles;
};

export default OnboardingFlow;
