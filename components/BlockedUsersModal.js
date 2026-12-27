import React, {useState} from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {ProfileAvatar} from './ProfileAvatar';
import {unblockUser} from '../utils/api';
import {useBlockedUsers} from '../utils/blockedUsers';
import {hebrewTextAlign} from '../utils/rtlLayout';

/** People the user blocked, with a way to unblock them. */
const BlockedUsersModal = ({visible, onClose}) => {
  const blocked = useBlockedUsers();
  const [busyId, setBusyId] = useState(null);

  const unblock = async id => {
    setBusyId(id);
    try {
      await unblockUser(id);
    } catch (err) {
      Alert.alert('', err?.message || 'ביטול החסימה נכשל. נסו שוב.');
    } finally {
      setBusyId(null);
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
          <Text style={styles.title}>משתמשים חסומים</Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {blocked.length ? (
              blocked.map(row => (
                <View key={row.subscription_id} style={styles.row}>
                  <ProfileAvatar
                    uri={row.image_url}
                    name={row.name}
                    size={36}
                    showRing={false}
                  />
                  <Text style={styles.name} numberOfLines={1}>
                    {row.name}
                  </Text>
                  <TouchableOpacity
                    onPress={() => unblock(row.subscription_id)}
                    disabled={busyId === row.subscription_id}
                    hitSlop={8}
                    accessibilityRole="button">
                    <Text style={styles.unblock}>
                      {busyId === row.subscription_id ? '...' : 'בטל חסימה'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ))
            ) : (
              <Text style={styles.empty}>אין משתמשים חסומים</Text>
            )}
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
    maxHeight: '75%',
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
  listContent: {gap: 14},
  row: {flexDirection: 'row', alignItems: 'center', gap: 10},
  name: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: 'Rubik-Regular',
    textAlign: hebrewTextAlign,
  },
  unblock: {
    color: '#FFC40A',
    fontSize: 15,
    fontFamily: 'Rubik-Regular',
  },
  empty: {
    color: '#D2D0DC',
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

export default BlockedUsersModal;
