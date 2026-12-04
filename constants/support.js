/** Tidio project public key for the support chat ("עזרה בצ׳אט"). Empty until the project is set up. */
export const TIDIO_PUBLIC_KEY = String(process.env.EXPO_PUBLIC_TIDIO_PUBLIC_KEY || '').trim();

/** Tidio's full-page chat for this project, or null when the key is not set. */
export const tidioChatUrl = () =>
  TIDIO_PUBLIC_KEY ? `https://www.tidio.com/talk/${encodeURIComponent(TIDIO_PUBLIC_KEY)}` : null;
