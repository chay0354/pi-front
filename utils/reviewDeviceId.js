import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';

const KEY = 'reviewDeviceId';
let pending = null;

/**
 * Random id of this installation, sent with a review so that a person without
 * an account can review each professional once. The server keeps only a hash.
 */
export function getReviewDeviceId() {
  if (!pending) {
    pending = (async () => {
      try {
        const saved = await AsyncStorage.getItem(KEY);
        if (saved) return saved;
      } catch (_) {}
      const id = Crypto.randomUUID();
      try {
        await AsyncStorage.setItem(KEY, id);
      } catch (_) {}
      return id;
    })();
  }
  return pending;
}
