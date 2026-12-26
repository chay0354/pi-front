import React, {useEffect, useState} from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {confirmAccountDeletion, startAccountDeletion} from '../utils/api';
import {isAppleSignInSupported, signInWithAppleIdToken} from '../utils/appleAuth';
import {useAndroidKeyboardPadding, useBackHidesKeyboardFirst} from '../utils/androidModalKeyboard';
import {hebrewTextAlign, physicalRightInputStyle} from '../utils/rtlLayout';

/**
 * Permanent account deletion: explain, confirm it is really the owner
 * (password / Apple / e-mailed code), delete.
 */
const DeleteAccountModal = ({visible, onClose, currentUser, onDeleted}) => {
  /** null = the warning; then 'password' | 'apple' | 'code'. */
  const [method, setMethod] = useState(null);
  const [token, setToken] = useState('');
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const keyboard = useAndroidKeyboardPadding();
  const onBack = useBackHidesKeyboardFirst(() => !busy && onClose?.());

  useEffect(() => {
    if (!visible) return;
    setMethod(null);
    setToken('');
    setValue('');
    setError('');
    setBusy(false);
  }, [visible]);

  const run = async action => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      const canceled =
        err?.code === 'ERR_REQUEST_CANCELED' || /cancell?ed/i.test(String(err?.message));
      if (!canceled) setError(err?.message || 'משהו השתבש. נסו שוב.');
    } finally {
      setBusy(false);
    }
  };

  const start = useCode =>
    run(async () => {
      const res = await startAccountDeletion(currentUser?.id, {
        appleAvailable: isAppleSignInSupported(),
        useCode,
      });
      setValue('');
      setToken(res.token || '');
      setMethod(res.method);
    });

  const remove = () =>
    run(async () => {
      let proof;
      if (method === 'apple') {
        const apple = await signInWithAppleIdToken();
        proof = {
          identity_token: apple.identityToken,
          authorization_code: apple.authorizationCode,
        };
      } else {
        proof = method === 'code' ? {code: value.trim(), token} : {password: value};
      }
      await confirmAccountDeletion(currentUser?.id, proof);
      onDeleted?.();
    });

  const ready =
    method === 'apple' ||
    (method === 'code' ? value.trim().length === 6 : value.length > 0);
  const email = String(currentUser?.email || '').trim();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent={Platform.OS === 'android'}
      onRequestClose={onBack}>
      <KeyboardAvoidingView
        style={[
          styles.root,
          keyboard.paddingBottom > 0 && {paddingBottom: keyboard.paddingBottom},
        ]}
        onLayout={keyboard.onLayout}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => !busy && onClose?.()}
          accessibilityLabel="סגור"
        />
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.card}
          keyboardShouldPersistTaps="handled"
          bounces={false}>
          <Text style={styles.title}>מחיקת חשבון</Text>
          {method === null ? (
            <Text style={styles.body}>
              החשבון יימחק לצמיתות, יחד עם המודעות, הפוסטים, הסטורי, התגובות, הדירוגים
              וההודעות שלך. אי אפשר לבטל או לשחזר אחרי המחיקה.
            </Text>
          ) : (
            <>
              <Text style={styles.body}>
                {method === 'apple'
                  ? 'כדי לוודא שזה החשבון שלך, צריך להתחבר שוב עם Apple. מיד אחר כך החשבון יימחק.'
                  : method === 'code'
                    ? `שלחנו קוד בן 6 ספרות אל ${email}. הזנת הקוד תמחק את החשבון לצמיתות.`
                    : 'כדי לוודא שזה החשבון שלך, צריך להזין את הסיסמה.'}
              </Text>
              {method !== 'apple' ? (
                <TextInput
                  key={method}
                  style={[styles.input, physicalRightInputStyle]}
                  value={value}
                  onChangeText={text =>
                    setValue(
                      method === 'code' ? text.replace(/\D/g, '').slice(0, 6) : text,
                    )
                  }
                  placeholder={method === 'code' ? 'קוד אימות' : 'סיסמה'}
                  placeholderTextColor="rgba(255,255,255,0.35)"
                  secureTextEntry={method === 'password'}
                  keyboardType={method === 'code' ? 'number-pad' : 'default'}
                  textContentType={method === 'code' ? 'oneTimeCode' : 'password'}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!busy}
                />
              ) : null}
              <TouchableOpacity
                onPress={() => start(true)}
                disabled={busy}
                hitSlop={8}
                accessibilityRole="button">
                <Text style={styles.link}>
                  {method === 'code' ? 'שלחו לי קוד חדש' : 'אימות עם קוד למייל במקום'}
                </Text>
              </TouchableOpacity>
            </>
          )}
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <TouchableOpacity
            style={[
              styles.button,
              styles.danger,
              (busy || (method !== null && !ready)) && styles.disabled,
            ]}
            onPress={() => (method === null ? start(false) : remove())}
            disabled={busy || (method !== null && !ready)}
            activeOpacity={0.85}
            accessibilityRole="button">
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>
                {method === null ? 'המשך למחיקה' : 'מחק את החשבון לצמיתות'}
              </Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.button}
            onPress={onClose}
            disabled={busy}
            activeOpacity={0.85}
            accessibilityRole="button">
            <Text style={styles.buttonText}>ביטול</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  scroll: {flexGrow: 0, width: '100%', maxWidth: 366},
  card: {
    backgroundColor: '#2B2A39',
    borderRadius: 16,
    padding: 24,
    gap: 14,
  },
  title: {
    color: '#F7F3E6',
    fontSize: 22,
    fontFamily: 'Rubik-SemiBold',
    textAlign: 'center',
  },
  body: {
    color: '#D2D0DC',
    fontSize: 16,
    lineHeight: 23,
    fontFamily: 'Rubik-Regular',
    textAlign: hebrewTextAlign,
    writingDirection: 'rtl',
  },
  input: {
    height: 52,
    borderWidth: 1,
    borderColor: '#8C85B3',
    borderRadius: 1000,
    paddingHorizontal: 18,
    color: '#FFFFFF',
    fontSize: 18,
    fontFamily: 'Rubik-Regular',
  },
  link: {
    color: '#D2D0DC',
    fontSize: 15,
    fontFamily: 'Rubik-Regular',
    textDecorationLine: 'underline',
    textAlign: 'center',
  },
  error: {
    color: '#FF8A8D',
    fontSize: 15,
    fontFamily: 'Rubik-Regular',
    textAlign: 'center',
  },
  button: {
    minHeight: 46,
    borderRadius: 1000,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4D4966',
  },
  danger: {backgroundColor: '#C93A3F', marginTop: 4},
  disabled: {opacity: 0.5},
  buttonText: {color: '#FFFFFF', fontSize: 17, fontFamily: 'Rubik-Medium'},
});

export default DeleteAccountModal;
