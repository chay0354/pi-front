import React from 'react';
import {
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {CONTACT_EMAILS} from '../utils/contactEmails';

/** "צור קשר": the company's addresses; a tap starts an e-mail. */
const ContactModal = ({visible, onClose}) => {
  const write = async email => {
    try {
      await Linking.openURL(`mailto:${email}`);
    } catch (e) {
      Alert.alert('צור קשר', `לא נמצאה אפליקציית מייל. אפשר לכתוב אלינו לכתובת ${email}`);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent={Platform.OS === 'android'}
      onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="סגור"
        />
        <View style={styles.card}>
          <Text style={styles.title}>צור קשר</Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {CONTACT_EMAILS.map(email => (
              <TouchableOpacity
                key={email}
                style={styles.row}
                onPress={() => write(email)}
                activeOpacity={0.8}
                accessibilityRole="link"
                accessibilityLabel={`שליחת מייל אל ${email}`}>
                <Text style={styles.email} numberOfLines={1} adjustsFontSizeToFit>
                  {email}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <TouchableOpacity
            style={styles.close}
            onPress={onClose}
            activeOpacity={0.85}
            accessibilityRole="button">
            <Text style={styles.closeText}>סגור</Text>
          </TouchableOpacity>
        </View>
      </View>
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
  card: {
    width: '100%',
    maxWidth: 366,
    maxHeight: '85%',
    backgroundColor: '#2B2A39',
    borderRadius: 16,
    padding: 24,
    gap: 16,
  },
  title: {
    color: '#F7F3E6',
    fontSize: 20,
    fontFamily: 'Rubik-SemiBold',
    textAlign: 'center',
  },
  list: {flexGrow: 0},
  listContent: {gap: 8},
  row: {
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3A384C',
  },
  email: {
    color: '#FFC40A',
    fontSize: 16,
    fontFamily: 'Rubik-Regular',
    textAlign: 'center',
  },
  close: {
    minHeight: 44,
    borderRadius: 1000,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4D4966',
  },
  closeText: {color: '#FFFFFF', fontSize: 17, fontFamily: 'Rubik-Medium'},
});

export default ContactModal;
