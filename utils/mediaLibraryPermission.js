import {Platform, Alert} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {MAX_VIDEO_DURATION_SEC} from './videoDurationLimit';

export async function ensureMediaLibraryPermission() {
  // Android's own photo picker hands over only what was picked, so no permission
  // is needed (Google Play allows READ_MEDIA_* only to apps that show the gallery).
  if (Platform.OS !== 'ios') return true;
  const existing = await ImagePicker.getMediaLibraryPermissionsAsync();
  if (existing.status === 'granted') return true;
  const requested = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (requested.status !== 'granted') {
    Alert.alert(
      'הרשאה נדרשת',
      'נדרשת הרשאה לגישה לספריית המדיה כדי להעלות תמונות וסרטונים.',
    );
    return false;
  }
  return true;
}

export const AD_VIDEO_PICKER_OPTIONS = {
  mediaTypes: ImagePicker.MediaTypeOptions.Videos,
  allowsEditing: false,
  quality: 1,
  videoMaxDuration: MAX_VIDEO_DURATION_SEC,
};
