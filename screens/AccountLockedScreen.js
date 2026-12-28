import React, {useState} from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ImageBackground,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import DeleteAccountModal from '../components/DeleteAccountModal';
import {Colors} from '../constants/styles';
import {getAccountLock} from '../utils/api';

/**
 * Apple doesn't let the iPhone app ask for a payment made outside it, so there the
 * price and the request to pay are only in the email.
 */
const ASKS_FOR_PAYMENT = Platform.OS !== 'ios';

/**
 * The free months of a coupon ended: the account stays closed until it is paid for.
 * Signing out and deleting the account stay possible.
 */
const AccountLockedScreen = ({lock, currentUser, onUnlocked, onLogout}) => {
  const insets = useSafeAreaInsets();
  /** null, 'check' or 'resend' */
  const [busy, setBusy] = useState(null);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);

  const run = async action => {
    if (busy) return;
    setBusy(action);
    try {
      const next = await getAccountLock(currentUser.id, {
        resend: action === 'resend',
      });
      if (!next.locked) {
        onUnlocked();
        return;
      }
      if (action === 'check') {
        Alert.alert('', 'החשבון עדיין נעול.');
      } else {
        Alert.alert(
          '',
          next.emailSent
            ? 'המייל נשלח. אם הוא לא מופיע, בדקו גם בספאם.'
            : 'לא הצלחנו לשלוח את המייל. נסו שוב בעוד דקה.',
        );
      }
    } catch {
      Alert.alert('', 'לא הצלחנו לבדוק. בדקו את החיבור לאינטרנט ונסו שוב.');
    } finally {
      setBusy(null);
    }
  };

  const ended = lock.freeMonths
    ? `${lock.freeMonths} החודשים החינמיים הסתיימו.`
    : 'התקופה החינמית הסתיימה.';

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
          החשבון נעול
        </Text>
        <Text style={styles.text}>
          {ASKS_FOR_PAYMENT ? `${ended} כדי להמשיך נדרש תשלום.` : ended}
        </Text>
        {ASKS_FOR_PAYMENT && lock.planName ? (
          <Text style={styles.plan}>
            {lock.planName}
            {'\n'}
            {lock.price}
          </Text>
        ) : null}
        <Text style={styles.text}>
          {ASKS_FOR_PAYMENT
            ? 'שלחנו פרטים לתשלום לכתובת:'
            : 'שלחנו פרטים להמשך לכתובת:'}
        </Text>
        <Text style={styles.email}>{currentUser?.email}</Text>
        <TouchableOpacity
          onPress={() => run('check')}
          disabled={!!busy}
          activeOpacity={0.85}
          accessibilityRole="button"
          style={styles.button}>
          <LinearGradient
            colors={['#FFE56A', '#F7C63A', '#E5A80F']}
            locations={[0.0456, 0.5076, 0.8831]}
            start={{x: 0, y: 0}}
            end={{x: 1, y: 1}}
            style={styles.buttonGradient}>
            {busy === 'check' ? (
              <ActivityIndicator color="#1e1d27" />
            ) : (
              <Text style={styles.buttonText}>בדקו שוב</Text>
            )}
          </LinearGradient>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => run('resend')}
          disabled={!!busy}
          accessibilityRole="button"
          style={styles.link}>
          <Text style={styles.linkText}>
            {busy === 'resend' ? 'שולח...' : 'לא קיבלתם? שלחו שוב'}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={onLogout}
          accessibilityRole="button"
          style={styles.link}>
          <Text style={styles.linkText}>התנתקות</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setShowDeleteAccount(true)}
          accessibilityRole="button"
          style={styles.link}>
          <Text style={styles.linkText}>מחיקת חשבון</Text>
        </TouchableOpacity>
      </View>
      <DeleteAccountModal
        visible={showDeleteAccount}
        onClose={() => setShowDeleteAccount(false)}
        currentUser={currentUser}
        onDeleted={() => {
          setShowDeleteAccount(false);
          onLogout();
          setTimeout(
            () => Alert.alert('החשבון נמחק', 'החשבון והתוכן שלך נמחקו.'),
            400,
          );
        }}
      />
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
  plan: {
    color: Colors.white100,
    fontSize: 17,
    lineHeight: 26,
    fontFamily: 'Rubik-Medium',
    textAlign: 'center',
  },
  link: {
    minHeight: 44,
    marginTop: -8,
    justifyContent: 'center',
  },
  linkText: {
    color: Colors.white100,
    fontSize: 15,
    fontFamily: 'Rubik-Medium',
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
});

export default AccountLockedScreen;
