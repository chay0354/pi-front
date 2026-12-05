/** Tidio project public key for the support chat ("עזרה בצ׳אט"); public, it is part of the widget's URL. */
export const TIDIO_PUBLIC_KEY =
  String(process.env.EXPO_PUBLIC_TIDIO_PUBLIC_KEY || '').trim() || '0ifokhw5mabk66kujpcmjzwqkedp1h8g';

/** Tidio's full-page chat for this project, or null when the key is not set. */
export const tidioChatUrl = () =>
  TIDIO_PUBLIC_KEY ? `https://www.tidio.com/talk/${encodeURIComponent(TIDIO_PUBLIC_KEY)}` : null;
