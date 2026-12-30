import React, {useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {WebView} from 'react-native-webview';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

/**
 * The apps are locked to portrait, so the phone's turn reaches no layout. Android
 * lets the tour's page read the motion sensor: it reports which way the phone is
 * held. iPhone would first show a permission question, so there the hint is tapped.
 */
const WATCH_TURN_JS = `(function () {
  var last = 0;
  window.addEventListener('devicemotion', function (e) {
    var g = e.accelerationIncludingGravity;
    if (!g || g.x == null) return;
    var next = g.x > 7 ? 90 : g.x < -7 ? -90 : Math.abs(g.y) > 7 ? 0 : last;
    if (next === last) return;
    last = next;
    window.ReactNativeWebView.postMessage(JSON.stringify({piTurn: next}));
  });
})(); true;`;

function StreamPlayer({url, title, onTurn}) {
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
        injectedJavaScript={Platform.OS === 'android' ? WATCH_TURN_JS : undefined}
        onMessage={e => {
          try {
            const {piTurn} = JSON.parse(e.nativeEvent.data);
            if ([0, 90, -90].includes(piTurn)) onTurn(piTurn);
          } catch (_) {
            /* the tour's own messages */
          }
        }}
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
  // Degrees the tour is turned by hand (hint or sensor) while the screen stays upright.
  const [turn, setTurn] = useState(0);
  const {width: screenWidth, height: screenHeight} = useWindowDimensions();
  const landscape = screenWidth > screenHeight;
  const turned = !landscape && turn !== 0;
  const full = landscape || turned;
  const start = () => {
    onOpen?.();
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    setTurn(0);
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
        <View style={styles.modal}>
          {/* One tree for every position: a remount would start the stream again. */}
          <View
            style={
              turned
                ? {
                    position: 'absolute',
                    width: screenHeight,
                    height: screenWidth,
                    top: (screenHeight - screenWidth) / 2,
                    left: (screenWidth - screenHeight) / 2,
                    transform: [{rotate: `${turn}deg`}],
                  }
                : [
                    styles.stage,
                    !landscape && {paddingTop: insets.top, paddingBottom: insets.bottom},
                  ]
            }>
            <View style={full ? styles.barHidden : styles.modalBar}>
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
            {open ? <StreamPlayer url={url} title={title} onTurn={setTurn} /> : null}
            {full ? (
              <View
                style={[
                  styles.fullButtons,
                  {paddingHorizontal: Math.max(14, turned ? insets.bottom : insets.right)},
                ]}
                pointerEvents="box-none">
                <View style={styles.fullColumn} pointerEvents="box-none">
                  <TouchableOpacity
                    onPress={close}
                    style={styles.roundButton}
                    accessibilityRole="button"
                    accessibilityLabel="סגירה">
                    <Text style={styles.closeText}>✕</Text>
                  </TouchableOpacity>
                  {turned ? (
                    <TouchableOpacity
                      onPress={() => setTurn(0)}
                      style={styles.roundButton}
                      accessibilityRole="button"
                      accessibilityLabel="חזרה לתצוגה לאורך">
                      <MaterialCommunityIcons name="phone-rotate-portrait" size={20} color="#FFFFFF" />
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>
            ) : (
              <View
                style={[styles.hintLayer, {bottom: insets.bottom + 28}]}
                pointerEvents="box-none">
                <TouchableOpacity
                  onPress={() => setTurn(90)}
                  style={styles.hint}
                  accessibilityRole="button"
                  accessibilityLabel="סובבו את הטלפון למסך מלא">
                  <MaterialCommunityIcons name="phone-rotate-landscape" size={20} color="#FFDFA3" />
                  <Text style={styles.hintText}>סובבו את הטלפון למסך מלא</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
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
  stage: {flex: 1},
  barHidden: {display: 'none'},
  fullButtons: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    justifyContent: 'flex-start',
    paddingTop: 14,
  },
  fullColumn: {gap: 12},
  roundButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(12,22,31,0.8)',
  },
  hintLayer: {position: 'absolute', left: 0, right: 0, alignItems: 'center'},
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  hintText: {fontSize: 14, fontFamily: 'Rubik-Regular', color: '#FFFFFF'},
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
