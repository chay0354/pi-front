/**
 * Phone website: the phone's own share sheet. Closing it is not an error, and
 * a browser without one copies the text instead.
 */
import RNWShare from 'react-native-web/dist/exports/Share/index?original';
import Alert from './Alert';

class Share extends RNWShare {
  static async share({title, message, url} = {}) {
    if (navigator.share) {
      const data = {};
      if (title) data.title = title;
      if (message) data.text = message;
      // Same text twice when the message already holds the link.
      if (url && !message?.includes(url)) data.url = url;
      try {
        await navigator.share(data);
        return {action: Share.sharedAction, activityType: null};
      } catch (error) {
        if (error?.name === 'AbortError') {
          return {action: Share.dismissedAction};
        }
        if (error?.name !== 'NotAllowedError') throw error;
      }
    }
    const text = message?.includes(url || '')
      ? message
      : [message, url].filter(Boolean).join('\n');
    await navigator.clipboard.writeText(text || '');
    Alert.alert('הועתק', 'אפשר להדביק ולשלוח בכל אפליקציה.');
    return {action: Share.sharedAction, activityType: null};
  }
}

export default Share;
