import React, {useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {WebView} from 'react-native-webview';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

function StreamPlayer({url, title}) {
  const [loading, setLoading] = useState(true);
  if (Platform.OS === 'web') {
    return React.createElement('iframe', {
      title,
      src: url,
      style: {flex: 1, width: '100%', border: 0, display: 'block', backgroundColor: '#10191e'},
      allow: 'autoplay; fullscreen',
      allowFullScreen: true,
    });
  }
  return (
    <View style={styles.player}>
      <WebView
        style={styles.webView}
        source={{uri: url}}
        originWhitelist={['https://*']}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        allowsFullscreenVideo
        // The visitor already tapped the cover; the stream may start by itself.
        mediaPlaybackRequiresUserAction={false}
        setSupportMultipleWindows={false}
        scrollEnabled={false}
        onLoadEnd={() => setLoading(false)}
      />
      {loading ? (
        <View style={styles.loader} pointerEvents="none">
          <ActivityIndicator size="large" color="#9BDCF7" />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Live-streamed 3D tour: a cover, and the player in full screen after a tap.
 * Every open player holds a paid streaming slot, so it exists only while the
 * viewer is open: closing unmounts it, which disconnects the stream.
 */
export default function StreamTour({url, cover, title, width, onOpen, onClose}) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const start = () => {
    onOpen?.();
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    onClose?.();
  };

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={start}
        style={[styles.cover, {width, height: (width * 9) / 16}]}
        accessibilityRole="button"
        accessibilityLabel={`התחלת ${title}`}>
        <Image source={cover} style={styles.coverImage} resizeMode="cover" />
        <View style={styles.startPill}>
          <MaterialCommunityIcons name="play" size={20} color="#FFDFA3" />
          <Text style={styles.startText}>התחלת הסיור</Text>
        </View>
      </TouchableOpacity>
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="fullScreen"
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={close}>
        <View style={[styles.modal, {paddingTop: insets.top, paddingBottom: insets.bottom}]}>
          <View style={styles.modalBar}>
            <Text style={styles.modalTitle}>{title}</Text>
            <TouchableOpacity
              onPress={close}
              style={styles.closeButton}
              accessibilityRole="button"
              accessibilityLabel="סגירה"
              hitSlop={{top: 10, bottom: 10, left: 10, right: 10}}>
              <Text style={styles.closeText}>✕</Text>
            </TouchableOpacity>
          </View>
          {open ? <StreamPlayer url={url} title={title} /> : null}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  cover: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#10191e',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  coverImage: {...StyleSheet.absoluteFillObject, width: '100%', height: '100%'},
  startPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#E3C48E',
    backgroundColor: 'rgba(12,22,31,0.88)',
  },
  startText: {fontSize: 16, fontFamily: 'Rubik-Medium', color: '#FFFFFF'},
  modal: {flex: 1, backgroundColor: '#10191e'},
  modalBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  modalTitle: {fontSize: 18, fontFamily: 'Rubik-Medium', color: '#FFFFFF'},
  closeButton: {width: 36, height: 36, alignItems: 'center', justifyContent: 'center'},
  closeText: {color: '#FFFFFF', fontSize: 20},
  player: {flex: 1},
  webView: {flex: 1, backgroundColor: '#10191e'},
  loader: {...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center'},
});
