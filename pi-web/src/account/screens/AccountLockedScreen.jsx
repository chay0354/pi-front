import {useState} from 'react';
import {getAccountLock} from '../../api/client';
import {AccountScreen, PrimaryButton, TextLink} from '../AccountUi';
import emailIcon from '../../assets/account/email-icon.png';
import styles from './FormScreens.module.css';

/**
 * The free months of a coupon ended: the account stays closed until it is paid for.
 * Same as AccountLockedScreen in the app.
 */
export default function AccountLockedScreen({lock, currentUser, onUnlocked, onLogout}) {
  /** null, 'check' or 'resend' */
  const [busy, setBusy] = useState(null);

  const run = async action => {
    if (busy) return;
    setBusy(action);
    try {
      const next = await getAccountLock(currentUser.id, {resend: action === 'resend'});
      if (!next.locked) {
        onUnlocked();
        return;
      }
      if (action === 'check') window.alert('החשבון עדיין נעול.');
      else if (next.emailSent) window.alert('המייל נשלח. אם הוא לא מופיע, בדקו גם בספאם.');
      else window.alert('לא הצלחנו לשלוח את המייל. נסו שוב בעוד דקה.');
    } catch {
      window.alert('לא הצלחנו לבדוק. בדקו את החיבור לאינטרנט ונסו שוב.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <AccountScreen title="" backdrop width={520}>
      <section className={styles.hold}>
        <img src={emailIcon} alt="" />
        <h2>החשבון נעול</h2>
        <p>
          {lock.freeMonths ? `${lock.freeMonths} החודשים החינמיים הסתיימו.` : 'התקופה החינמית הסתיימה.'} כדי להמשיך נדרש
          תשלום.
        </p>
        {lock.planName ? (
          <p>
            {lock.planName}
            <br />
            {lock.price}
          </p>
        ) : null}
        <p>שלחנו פרטים לתשלום לכתובת:</p>
        <strong dir="ltr">{currentUser.email}</strong>
        <PrimaryButton loading={busy === 'check'} onClick={() => run('check')}>
          בדקו שוב
        </PrimaryButton>
        <TextLink disabled={!!busy} onClick={() => run('resend')}>
          {busy === 'resend' ? 'שולח...' : 'לא קיבלתם? שלחו שוב'}
        </TextLink>
        <TextLink onClick={onLogout}>התנתקות</TextLink>
      </section>
    </AccountScreen>
  );
}
