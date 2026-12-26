import React, {useEffect, useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  BackHandler,
  Platform,
} from 'react-native';
import {AndroidDarkStatusIcons} from '../components/AndroidDarkStatusIcons';
import {WebView} from 'react-native-webview';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {TIDIO_PAGE_BASE_URL, tidioChatUrl, tidioWidgetHtml} from '../constants/support';

/**
 * עזרה בצ׳אט — the Tidio support chat, full screen, opened from the main menu.
 * Native: the Tidio widget in Hebrew with the signed-in user identified (no email asked).
 */
const SupportChatScreen = ({onClose, currentUser = null}) => {
  const insets = useSafeAreaInsets();
  const url = tidioChatUrl();
  const html = Platform.OS === 'web' ? null : tidioWidgetHtml(currentUser);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose?.();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  let content;
  if (!url) {
    content = <Text style={styles.message}>צ׳אט התמיכה יהיה זמין בקרוב.</Text>;
  } else if (failed) {
    content = (
      <Text style={styles.message}>לא ניתן לפתוח את צ׳אט התמיכה כרגע. נסו שוב בעוד כמה דקות.</Text>
    );
  } else if (Platform.OS === 'web') {
    content = React.createElement('iframe', {
      src: url,
      title: 'עזרה בצ׳אט',
      style: {flex: 1, width: '100%', height: '100%', border: 0},
      allow: 'microphone; camera; clipboard-write',
    });
  } else {
    content = (
      <View style={styles.webWrap}>
        <WebView
          source={{html, baseUrl: TIDIO_PAGE_BASE_URL}}
          originWhitelist={['*']}
          style={styles.web}
          onMessage={e => {
            const msg = e?.nativeEvent?.data;
            if (msg === 'ready') setLoading(false);
            else if (msg === 'close') onClose?.();
            else if (msg === 'error') setFailed(true);
          }}
          onError={() => setFailed(true)}
          javaScriptEnabled
          domStorageEnabled
          sharedCookiesEnabled
          allowsInlineMediaPlayback
          setSupportMultipleWindows={false}
        />
        {loading ? (
          <View style={styles.loader} pointerEvents="none">
            <ActivityIndicator size="large" color="#E5A80F" />
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={[styles.root, {paddingTop: insets.top, paddingBottom: insets.bottom}]}>
      <AndroidDarkStatusIcons />
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onClose}
          style={styles.backBtn}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="חזרה">
          <Text style={styles.backChevron}>{'\u200E‹'}</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle} accessibilityRole="header">
          עזרה בצ׳אט
        </Text>
        <View style={styles.backBtn} />
      </View>
      <View style={styles.body}>{content}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#dddddd',
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backChevron: {
    fontSize: 28,
    color: '#000000',
    fontWeight: '300',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '600',
    color: '#000000',
  },
  body: {
    flex: 1,
  },
  webWrap: {
    flex: 1,
  },
  web: {
    flex: 1,
  },
  loader: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#ffffff',
  },
  message: {
    marginTop: 48,
    paddingHorizontal: 24,
    textAlign: 'center',
    fontSize: 16,
    color: '#000000',
    writingDirection: 'rtl',
  },
});

export default SupportChatScreen;
