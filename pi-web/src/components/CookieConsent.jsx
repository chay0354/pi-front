import {useState} from 'react';
import TermsOfUseScreen from '../account/screens/TermsOfUseScreen';
import styles from './CookieConsent.module.css';

/** Saved choice: 'all' (approved) or 'essential' (only what the site needs to work). */
export const COOKIE_CONSENT_KEY = 'pi_cookie_consent';

export function readCookieConsent() {
  try {
    return window.localStorage.getItem(COOKIE_CONSENT_KEY);
  } catch {
    return null;
  }
}

/**
 * First-visit cookie consent (Privacy Protection Law amendment 13, as the terms state:
 * no tracking before consent). Shown until the visitor approves or declines.
 */
export default function CookieConsent() {
  const [choice, setChoice] = useState(readCookieConsent);
  const [termsOpen, setTermsOpen] = useState(false);

  if (choice) return null;

  const save = value => {
    try {
      window.localStorage.setItem(COOKIE_CONSENT_KEY, value);
    } catch {
      /* private mode: keep the choice for this visit only */
    }
    setChoice(value);
    window.dispatchEvent(new CustomEvent('pi-cookie-consent', {detail: value}));
  };

  return (
    <>
      <section className={styles.popup} role="dialog" aria-labelledby="pi-cookie-title" dir="rtl">
        <h2 id="pi-cookie-title" className={styles.title}>
          האתר משתמש בקבצי Cookies
        </h2>
        <p className={styles.text}>
          אנחנו משתמשים בקבצי עוגיות (Cookies) כדי שהאתר יעבוד כראוי, כדי לשפר את חוויית הגלישה ולהתאים לך תוכן.
          לא נבצע מעקב לפני שתאשר/י, וניתן לבטל את ההסכמה בכל עת. לפרטים נוספים ראו את{' '}
          <button type="button" className={styles.link} onClick={() => setTermsOpen(true)}>
            תנאי השימוש ומדיניות הפרטיות
          </button>
          .
        </p>
        <div className={styles.actions}>
          <button type="button" className={styles.accept} onClick={() => save('all')} autoFocus>
            אישור
          </button>
          <button type="button" className={styles.decline} onClick={() => save('essential')}>
            רק עוגיות הכרחיות
          </button>
        </div>
      </section>
      {termsOpen ? (
        <div className={styles.terms}>
          <TermsOfUseScreen onClose={() => setTermsOpen(false)} />
        </div>
      ) : null}
    </>
  );
}
