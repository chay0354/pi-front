import React, {useEffect, useState} from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import CompanyReportScreen from '../screens/CompanyReportScreen';
import {blockUser} from '../utils/api';
import {useBackHidesKeyboardFirst} from '../utils/androidModalKeyboard';
import {hebrewTextAlign} from '../utils/rtlLayout';

/** Asks first, then blocks. `target.user` is an account id or a chat e-mail. */
export function confirmBlockUser({target, currentUser, onBlocked}) {
  if (!currentUser?.id) {
    Alert.alert('חסימת משתמש', 'כדי לחסום משתמש צריך להתחבר לחשבון.');
    return;
  }
  const name = String(target?.name || '').trim() || 'המשתמש';
  Alert.alert(
    `לחסום את ${name}?`,
    'לא תראו יותר מודעות, פוסטים, סטורי, תגובות והודעות של המשתמש, והוא לא יוכל לשלוח לכם הודעות. אפשר לבטל את החסימה בהגדרות.',
    [
      {text: 'ביטול', style: 'cancel'},
      {
        text: 'חסום',
        style: 'destructive',
        onPress: async () => {
          try {
            const blockedId = await blockUser(target.user, {
              name: target.name,
              imageUrl: target.imageUrl,
            });
            onBlocked?.(blockedId);
          } catch (err) {
            Alert.alert('', err?.message || 'החסימה נכשלה. נסו שוב.');
          }
        },
      },
    ],
  );
}

/**
 * "דווח / חסום משתמש" for one comment, chat message or story. The report itself
 * is the app's existing report form.
 *
 * target:  {user, name, imageUrl}
 * content: {type: 'comment' | 'chat' | 'story', id, listingId}
 */
const UserActionsSheet = ({
  visible,
  onClose,
  target,
  content,
  currentUser,
  onBlocked,
  startWithReport = false,
}) => {
  const [reporting, setReporting] = useState(false);
  const onBack = useBackHidesKeyboardFirst(onClose);

  useEffect(() => {
    if (visible) setReporting(startWithReport);
  }, [visible, startWithReport]);

  if (!visible || !target) return null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent={Platform.OS === 'android'}
      onRequestClose={onBack}>
      {reporting ? (
        <KeyboardAvoidingView
          style={styles.report}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <CompanyReportScreen
            reportSubjectType="content"
            reportedUser={target.user}
            reportedListingId={content?.listingId || null}
            contentType={content?.type}
            contentId={content?.id}
            companyDisplayName={target.name}
            currentUser={currentUser}
            onClose={onClose}
            onSubmittedSuccessfully={() => {
              onClose?.();
              // iOS drops an alert that opens while its modal is closing.
              setTimeout(
                () => Alert.alert('הדיווח התקבל', 'תודה, נבדוק אותו בהקדם.'),
                400,
              );
            }}
          />
        </KeyboardAvoidingView>
      ) : (
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <View style={styles.handle} />
            <TouchableOpacity
              style={styles.item}
              activeOpacity={0.7}
              onPress={() => setReporting(true)}
              accessibilityRole="button"
              accessibilityLabel="דווח">
              <Text style={styles.itemText}>דווח</Text>
              <MaterialCommunityIcons name="alert-outline" size={22} color="#F7F3E6" />
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity
              style={styles.item}
              activeOpacity={0.7}
              onPress={() =>
                confirmBlockUser({
                  target,
                  currentUser,
                  onBlocked: blockedId => {
                    onClose?.();
                    onBlocked?.(blockedId);
                  },
                })
              }
              accessibilityRole="button"
              accessibilityLabel="חסום משתמש">
              <Text style={[styles.itemText, styles.danger]}>חסום משתמש</Text>
              <MaterialCommunityIcons name="block-helper" size={20} color="#E5484D" />
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity
              style={styles.item}
              activeOpacity={0.7}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="ביטול">
              <Text style={styles.itemText}>ביטול</Text>
              <MaterialCommunityIcons name="close" size={22} color="#F7F3E6" />
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      )}
    </Modal>
  );
};

// Same look as the "מחק הודעה" menu in the chat.
const styles = StyleSheet.create({
  report: {flex: 1, backgroundColor: '#1E1D27'},
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#2B2A39',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    paddingBottom: 28,
    paddingHorizontal: 8,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.25)',
    marginBottom: 8,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 14,
  },
  itemText: {
    fontSize: 17,
    fontFamily: 'Rubik-Medium',
    color: '#FFFFFF',
    textAlign: hebrewTextAlign,
    writingDirection: 'rtl',
  },
  danger: {color: '#E5484D'},
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginHorizontal: 16,
  },
});

export default UserActionsSheet;
