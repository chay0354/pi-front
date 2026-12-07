import {useEffect, useRef, useState} from 'react';
import {MortgageIcon} from '../components/figma/home.generated';
import {AppraisalIcon, ArchitectIcon, BrokerIcon, InteriorIcon, InvestorIcon, LawyerIcon} from './promoIcons';
import {isReduceMotion} from '../a11y/prefs';
import styles from '../screens/HomeScreen.module.css';

const ROTATE_MS = 4600;
const LEAVE_MS = 420;
const ENTER_MS = 560;

const SLIDES = [
  {type: 'יועץ משכנתאות', question: 'מחפשים יועצי משכנתאות?', Icon: MortgageIcon},
  {type: 'אדריכלות', question: 'מחפשים אדריכלים?', Icon: ArchitectIcon},
  {type: 'תיווך', question: 'מחפשים מתווכים?', Icon: BrokerIcon},
  {type: 'עיצוב פנים', question: 'מחפשים מעצבי פנים?', Icon: InteriorIcon},
  {type: 'שמאות', question: 'מחפשים שמאי מקרקעין?', Icon: AppraisalIcon},
  {type: 'עורך דין', question: 'מחפשים עורך דין?', Icon: LawyerIcon},
  {type: 'מלווה משקיעים', question: 'מחפשים מלווה משקיעים?', Icon: InvestorIcon},
];

/** Cycles the professional cards; click opens the directory filtered to the one on screen. */
export default function ProPromo({onOpen}) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState('shown');
  const paused = useRef(false);
  const phaseRef = useRef('shown');

  useEffect(() => {
    let leaveTimer = 0;
    let enterTimer = 0;
    const tick = () => {
      if (paused.current || phaseRef.current !== 'shown') return;
      if (isReduceMotion()) {
        setIndex(i => (i + 1) % SLIDES.length);
        return;
      }
      phaseRef.current = 'leave';
      setPhase('leave');
      leaveTimer = window.setTimeout(() => {
        setIndex(i => (i + 1) % SLIDES.length);
        phaseRef.current = 'enter';
        setPhase('enter');
        enterTimer = window.setTimeout(() => {
          phaseRef.current = 'shown';
          setPhase('shown');
        }, ENTER_MS);
      }, LEAVE_MS);
    };
    const id = window.setInterval(tick, ROTATE_MS);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(leaveTimer);
      window.clearTimeout(enterTimer);
    };
  }, []);

  const slide = SLIDES[index];
  const Icon = slide.Icon;
  const motionClass =
    phase === 'leave' ? styles.mortgageLeave : phase === 'enter' ? styles.mortgageEnter : '';

  return (
    <button
      type="button"
      className={styles.mortgage}
      aria-label={slide.question}
      onMouseEnter={() => {
        paused.current = true;
      }}
      onMouseLeave={() => {
        paused.current = false;
      }}
      onClick={() => onOpen?.(slide.type)}>
      <span key={slide.type} className={`${styles.mortgageInner} ${motionClass}`}>
        <Icon />
        <p className={styles.mortgageText} dir="auto">
          {slide.question}
        </p>
      </span>
    </button>
  );
}
