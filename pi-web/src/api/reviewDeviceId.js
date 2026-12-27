const KEY = 'reviewDeviceId';
let current = null;

/**
 * Random id of this browser, sent with a review so that a person without an
 * account can review each professional once. The server keeps only a hash.
 */
export function getReviewDeviceId() {
  if (current) return current;
  try {
    current = localStorage.getItem(KEY);
  } catch {
    /* storage is blocked */
  }
  if (!current) {
    current = crypto.randomUUID();
    try {
      localStorage.setItem(KEY, current);
    } catch {
      /* storage is blocked */
    }
  }
  return current;
}
