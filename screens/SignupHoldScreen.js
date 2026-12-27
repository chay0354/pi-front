import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  ImageBackground,
  Keyboard,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {Colors} from '../constants/styles';
import {getSignupCompletionStatus, resendVerificationCode} from '../utils/api';

const CHECK_EVERY_MS = 5000;
/** The server sends at most one email a minute. */
const RESEND_WAIT_SECONDS = 60;

/**
 * Last step of a business sign-up: the account opens only from the link in the
 * second email, and there is no way past this screen until then. It checks by
 * itself, and right away when the person comes back from the mail app.
 */
const SignupHoldScreen = ({hold, onCompleted, onEnded}) => {
  const insets = useSafeAreaInsets();
  const [isChecking, setIsChecking] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [emailSent, setEmailSent] = useState(hold.emailSent !== false);
  const [resendWait, setResendWait] = useState(
    hold.emailSent !== false ? RESEND_WAIT_SECONDS : 0,
  );
  const doneRef = useRef(false);
  const busyRef = useRef(false);

  /** Returns 'waiting', 'done', 'busy' or 'error'. */
  const check = useCallback(async () => {
    if (doneRef.current) return 'done';
    if (busyRef.current) return 'busy';
    busyRef.current = true;
    try {
      const status = await getSignupCompletionStatus(hold.holdToken);
      if (doneRef.current) return 'done';
      if (status.completed) {
        doneRef.current = true;
        onCompleted(status.subscription);
        return 'done';
      }
      if (status.ended) {
        doneRef.current = true;
        Alert.alert('', status.message);
        onEnded();
        return 'done';
      }
      return 'waiting';
    } catch {
      return 'error';
    } finally {
      busyRef.current = false;
    }
  }, [hold.holdToken, onCompleted, onEnded]);

  useEffect(() => {
    Keyboard.dismiss();
    check();
    const timer = setInterval(() => {
      if (AppState.currentState !== 'background') check();
    }, CHECK_EVERY_MS);
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') check();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [check]);

  useEffect(() => {
    if (resendWait <= 0) return undefined;
    const timer = setTimeout(() => setResendWait(n => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendWait]);

  const handleCheck = async () => {
    if (isChecking) return;
    setIsChecking(true);
    const result = await check();
    setIsChecking(false);
    if (result === 'waiting') {
      Alert.alert('', 'עדיין לא אישרתם. פתחו את המייל ולחצו על הקישור.');
    } else if (result === 'error') {
      Alert.alert('', 'לא הצלחנו לבדוק. בדקו את החיבור לאינטרנט ונסו שוב.');
    }
  };

  const handleResend = async () => {
    if (isResending || resendWait > 0) return;
    setIsResending(true);
    try {
      await resendVerificationCode(hold.email, hold.subscriptionId);
      setEmailSent(true);
      setResendWait(RESEND_WAIT_SECONDS);
    } catch (error) {
      // Not found also means that the link was just opened.
      if ((await check()) !== 'done') {
        Alert.alert('', 'לא הצלחנו לשלוח את המייל. נסו שוב בעוד דקה.');
      }
    } finally {
      setIsResending(false);
    }
  };

  return (
    <ImageBackground
      source={require('../assets/subscription-background.png')}
      style={styles.container}
      resizeMode="cover">
      <View style={styles.overlay} />
      <View
        style={[
          styles.content,
          {paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24},
        ]}>
        <Image
          source={require('../assets/email-icon.png')}
          style={styles.icon}
          resizeMode="contain"
        />
        <Text style={styles.title} accessibilityRole="header">
          {emailSent
            ? 'נשלח אליכם מייל להמשך התהליך'
            : 'לא הצלחנו לשלוח את המייל להמשך התהליך'}
        </Text>
        <Text style={styles.email}>{hold.email}</Text>
        <Text style={styles.text}>
          {emailSent
            ? 'פתחו את המייל ולחצו על הקישור כדי לאשר. החשבון ייפתח רק אחרי האישור.'
            : 'לחצו על "שלחו שוב" כדי לקבל את המייל.'}
        </Text>
        <TouchableOpacity
          onPress={handleCheck}
          disabled={isChecking}
          activeOpacity={0.85}
          accessibilityRole="button"
          style={styles.button}>
          <LinearGradient
            colors={['#FFE56A', '#F7C63A', '#E5A80F']}
            locations={[0.0456, 0.5076, 0.8831]}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={styles.buttonGradient}>
            {isChecking ? (
              <ActivityIndicator color="#1e1d27" />
            ) : (
              <Text style={styles.buttonText}>אישרתי במייל</Text>
            )}
          </LinearGradient>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={handleResend}
          disabled={isResending || resendWait > 0}
          accessibilityRole="button"
          style={styles.resend}>
          <Text
            style={[
              styles.resendText,
              resendWait > 0 && styles.resendTextWaiting,
            ]}>
            {isResending
              ? 'שולח...'
              : resendWait > 0
                ? `לא קיבלתם? אפשר לשלוח שוב בעוד ${resendWait} שניות`
                : 'לא קיבלתם? שלחו שוב'}
          </Text>
        </TouchableOpacity>
      </View>
    </ImageBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1e1d27',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(30,29,39,0.55)',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 16,
  },
  icon: {
    width: 72,
    height: 72,
    marginBottom: 8,
  },
  title: {
    color: Colors.white100,
    fontSize: 26,
    lineHeight: 34,
    fontFamily: 'Rubik-SemiBold',
    textAlign: 'center',
  },
  email: {
    color: '#ffc40a',
    fontSize: 17,
    fontFamily: 'Rubik-Medium',
    textAlign: 'center',
  },
  text: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 16,
    lineHeight: 24,
    fontFamily: 'Rubik-Regular',
    textAlign: 'center',
  },
  button: {
    width: '100%',
    height: 52,
    borderRadius: 1000,
    overflow: 'hidden',
    marginTop: 16,
  },
  buttonGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    color: '#1e1d27',
    fontSize: 18,
    fontFamily: 'Rubik-SemiBold',
  },
  resend: {
    minHeight: 44,
    justifyContent: 'center',
  },
  resendText: {
    color: Colors.white100,
    fontSize: 15,
    fontFamily: 'Rubik-Medium',
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
  resendTextWaiting: {
    color: 'rgba(255,255,255,0.55)',
    textDecorationLine: 'none',
  },
});

export default SignupHoldScreen;
