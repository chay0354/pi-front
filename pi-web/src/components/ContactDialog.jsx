import {useEffect} from 'react';
import {CONTACT_EMAILS} from '../support/contactEmails';
import styles from './ContactDialog.module.css';

/** "צור קשר": the company's addresses; a click starts an e-mail. */
export default function ContactDialog({onClose}) {
  // Capture: Escape closes this dialog only, not the menu under it.
  useEffect(() => {
    const onKey = e => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className={styles.root}>
      <button type="button" className={styles.backdrop} aria-label="סגירה" tabIndex={-1} onClick={onClose} />
      <section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="contact-title" dir="rtl">
        <h2 id="contact-title" className={styles.title}>
          צור קשר
        </h2>
        <ul className={styles.list}>
          {CONTACT_EMAILS.map(email => (
            <li key={email}>
              <a className={styles.email} href={`mailto:${email}`} dir="ltr">
                {email}
              </a>
            </li>
          ))}
        </ul>
        <button type="button" className={styles.close} autoFocus onClick={onClose}>
          סגור
        </button>
      </section>
    </div>
  );
}
