import {Alert, Platform} from 'react-native';

/** React Native titles every plain alert() "Alert", in English. Show only the text. */
if (Platform.OS !== 'web') {
  global.alert = message => Alert.alert('', String(message ?? ''));
}
