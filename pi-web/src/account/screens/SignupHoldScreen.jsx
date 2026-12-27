import {useCallback, useEffect, useRef, useState} from 'react';
import {getSignupCompletionStatus, resendVerificationCode} from '../../api/client';
import {AccountScreen, PrimaryButton, TextLink} from '../AccountUi';
import emailIcon from '../../assets/account/email-icon.png';
import styles from './FormScreens.module.css';

const CHECK_EVERY_MS = 5000;
/** The server sends at most one email a minute. */
const RESEND_WAIT_SECONDS = 60;

/**
 * Last step of a business sign-up: the account opens only from the link in the
 * second email, and there is no way past this screen until then. It checks by
 * itself, and right away when the person comes back to the tab.
 */
export default function SignupHoldScreen({hold, onCompleted, onEnded}) {
  const [isChecking, setIsChecking] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [emailSent, setEmailSent] = useState(hold.emailSent !== false);
  const [resendWait, setResendWait] = useState(hold.emailSent !== false ? RESEND_WAIT_SECONDS : 0);
  const doneRef = useRef(false);
  const busyRef = useRef(false);
  const handlersRef = useRef({});
  handlersRef.current = {onCompleted, onEnded};

  /** Returns 'waiting', 'done', 'busy' or 'error'. */
  const check = useCallback(async () => {
    if (doneRef.current) return 'done';
    if (busyRef.current) return 'busy';
    busyRef.current = true;
    try {
      const status = await getSignupCompletionStatus(hold.holdToken);
      if (status.completed) {
        doneRef.current = true;
        handlersRef.current.onCompleted(status.subscription);
        return 'done';
      }
      if (status.ended) {
        doneRef.current = true;
        window.alert(status.message);
        handlersRef.current.onEnded();
        return 'done';
      }
      return 'waiting';
    } catch {
      return 'error';
    } finally {
      busyRef.current = false;
    }
  }, [hold.holdToken]);

  useEffect(() => {
    check();
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') check();
    }, CHECK_EVERY_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [check]);

  useEffect(() => {
    if (resendWait <= 0) return undefined;
    const timer = setTimeout(() => setResendWait(n => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendWait]);

  const handleCheck = async () => {
    if (isChecking) return;
    setIsChecking(true);
    const result = await check();
    setIsChecking(false);
    if (result === 'waiting') window.alert('עדיין לא אישרתם. פתחו את המייל ולחצו על הקישור.');
    else if (result === 'error') window.alert('לא הצלחנו לבדוק. בדקו את החיבור לאינטרנט ונסו שוב.');
  };

  const handleResend = async () => {
    if (isResending || resendWait > 0) return;
    setIsResending(true);
    try {
      await resendVerificationCode(hold.email, hold.subscriptionId);
      setEmailSent(true);
      setResendWait(RESEND_WAIT_SECONDS);
    } catch {
      // Not found also means that the link was just opened.
      if ((await check()) !== 'done') window.alert('לא הצלחנו לשלוח את המייל. נסו שוב בעוד דקה.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <AccountScreen title="" backdrop width={520}>
      <section className={styles.hold}>
        <img src={emailIcon} alt="" />
        <h2>{emailSent ? 'נשלח אליכם מייל להמשך התהליך' : 'לא הצלחנו לשלוח את המייל להמשך התהליך'}</h2>
        <strong dir="ltr">{hold.email}</strong>
        <p>
          {emailSent
            ? 'פתחו את המייל ולחצו על הקישור כדי לאשר. החשבון ייפתח רק אחרי האישור.'
            : 'לחצו על "שלחו שוב" כדי לקבל את המייל.'}
        </p>
        <PrimaryButton loading={isChecking} onClick={handleCheck}>
          אישרתי במייל
        </PrimaryButton>
        <TextLink disabled={isResending || resendWait > 0} onClick={handleResend}>
          {isResending
            ? 'שולח...'
            : resendWait > 0
              ? `לא קיבלתם? אפשר לשלוח שוב בעוד ${resendWait} שניות`
              : 'לא קיבלתם? שלחו שוב'}
        </TextLink>
      </section>
    </AccountScreen>
  );
}
