// TEMP-IOS-MIRROR: dev-only QA hook. Do not commit.
import {Platform} from 'react-native';
import {captureScreen} from 'react-native-view-shot';

const HOST = 'http://192.168.1.89:8099';

if (__DEV__ && Platform.OS === 'ios') {
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const data = await captureScreen({format: 'jpg', quality: 0.55, result: 'base64'});
      await fetch(`${HOST}/shot`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({data}),
      });
    } catch (e) {
      fetch(`${HOST}/log`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({msg: `capture failed: ${e?.message}`}),
      }).catch(() => {});
    } finally {
      busy = false;
    }
  }, 2500);

  setInterval(async () => {
    try {
      const res = await fetch(`${HOST}/cmd`);
      const cmd = await res.json();
      if (!cmd?.code) return;
      let result;
      try {
        // eslint-disable-next-line no-new-func
        const mods = {
          RN: require('react-native'),
          Google: require('@react-native-google-signin/google-signin'),
          Apple: require('expo-apple-authentication'),
          log: msg =>
            fetch(`${HOST}/log`, {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({msg: `step ${msg}`}),
            }),
        };
        result = await new Function('nav', 'mods', cmd.code)(global.__piNav, mods);
      } catch (e) {
        result = `error: ${e?.message}`;
      }
      await fetch(`${HOST}/log`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({msg: `cmd ${cmd.id}: ${String(result).slice(0, 2000)}`}),
      });
    } catch (_) {}
  }, 1000);
}
