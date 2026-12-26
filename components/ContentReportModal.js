import React, {useEffect, useState} from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import CompanyReportScreen, {reportDoneAlert} from '../screens/CompanyReportScreen';
import {useBackHidesKeyboardFirst} from '../utils/androidModalKeyboard';

/**
 * The app's report form for one comment, chat message or story. Blocking the
 * person is an option inside the form.
 *
 * target:  {user, name, imageUrl}; `user` is an account id or a chat e-mail
 * content: {type: 'comment' | 'chat' | 'story', id, listingId}
 */
const ContentReportModal = ({
  visible,
  onClose,
  target,
  content,
  currentUser,
  onBlocked,
}) => {
  const onBack = useBackHidesKeyboardFirst(onClose);
  const {width: windowWidth} = useWindowDimensions();
  /**
   * Android's window gets its size only once it is shown. A form mounted before
   * that opened as wide as its text, then jumped.
   */
  const [shown, setShown] = useState(Platform.OS !== 'android');
  useEffect(() => {
    if (!visible && Platform.OS === 'android') setShown(false);
  }, [visible]);

  if (!visible || !target) return null;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent={Platform.OS === 'android'}
      onShow={() => setShown(true)}
      onRequestClose={onBack}>
      <KeyboardAvoidingView
        style={[
          styles.report,
          Platform.OS === 'android' && {width: windowWidth},
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {shown ? (
          <CompanyReportScreen
            reportSubjectType="content"
            reportedUser={target.user}
            reportedListingId={content?.listingId || null}
            contentType={content?.type}
            contentId={content?.id}
            companyDisplayName={target.name}
            blockTarget={target}
            currentUser={currentUser}
            onClose={onClose}
            onSubmittedSuccessfully={result => {
              onClose?.();
              if (result.blocked) onBlocked?.();
              // iOS drops an alert that opens while a modal is closing.
              setTimeout(
                () => Alert.alert(...reportDoneAlert(result)),
                result.blocked ? 800 : 400,
              );
            }}
          />
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  report: {flex: 1, backgroundColor: '#1E1D27'},
});

export default ContentReportModal;
