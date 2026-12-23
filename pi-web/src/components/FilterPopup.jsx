import {useEffect, useRef, useState} from 'react';
import radioChecked from '../assets/figma/filter-panel/radio-checked.svg';
import radio from '../assets/figma/filter-panel/radio.svg';
import iconClose from '../assets/figma/filter-panel/close.svg';
import divider from '../assets/figma/filter-panel/divider.svg';
import {
  AREA_FILTER_CAP,
  BNB_REGIONS,
  apartmentTypeOptions,
  areaBoundsToFilter,
  priceLimits,
  typeOptions,
} from '../feed/feedFilters';
import styles from './FilterPopup.module.css';

const TITLES = {
  search: 'חיפוש מודעה',
  city: 'עיר',
  apartmentType: 'סוג דירה',
  type: 'סוג',
  office: 'סוג',
  rooms: 'חדרים',
  meter: 'מטר',
  donam: 'דונם',
  preferences: 'העדפות',
  price: 'מחיר',
};

const digits = v => String(v ?? '').replace(/[^\d]/g, '');
const formatMoney = n => (n == null || n === '' ? '' : Number(n).toLocaleString('en-US'));

/** Rooms stepper: half-room jumps, then "6+" for six or more. */
const ROOM_STEPS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, '6+'];

function formatRoomStep(value) {
  if (value === '6+') return '6+';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  const half = Math.round(n * 2) / 2;
  return Number.isInteger(half) ? String(half) : String(half);
}

function nearestRoomStep(raw) {
  const text = String(raw ?? '').trim().replace(',', '.');
  if (!text) return null;
  if (text === '6+' || text === '6 +') return '6+';
  const n = Number(text);
  if (!Number.isFinite(n)) return null;
  if (n > 6) return '6+';
  const half = Math.round(Math.max(1, n) * 2) / 2;
  if (half > 6) return '6+';
  return half < 1 ? 1 : half;
}

function roomStepIndex(value) {
  const exact = ROOM_STEPS.indexOf(value);
  if (exact >= 0) return exact;
  const snapped = nearestRoomStep(value);
  const idx = ROOM_STEPS.indexOf(snapped);
  return idx < 0 ? 0 : idx;
}

function CheckRow({label, checked, onToggle}) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} className={styles.checkRow} onClick={onToggle}>
      <img className={styles.checkMark} src={checked ? radioChecked : radio} alt="" />
      <span className={styles.checkLabel}>{label}</span>
    </button>
  );
}

/** `optional`: an empty value means no filter, shows the placeholder and sits one step below the minimum. */
function Stepper({label, value, suffix, min = 0, max = Infinity, steps, onChange, placeholder, optional = false}) {
  const format = v => (steps && v != null ? formatRoomStep(steps[roomStepIndex(v)]) : String(v ?? ''));
  const [draft, setDraft] = useState(format(value));
  useEffect(() => setDraft(format(value)), [value]);
  const clamp = n => Math.max(min, Math.min(max, n));
  const commit = () => {
    if (optional && !draft.trim()) {
      onChange(null);
      return;
    }
    if (steps) {
      const next = nearestRoomStep(draft);
      if (next == null) setDraft(format(value));
      else onChange(next);
      return;
    }
    const d = digits(draft);
    if (!d) {
      if (placeholder) onChange(null);
      else setDraft(String(value ?? ''));
      return;
    }
    onChange(clamp(parseInt(d, 10)));
  };
  const shift = dir => {
    const first = steps ? steps[0] : min;
    if (optional && (value == null || (dir < 0 && value === first))) {
      onChange(value == null && dir > 0 ? first : null);
      return;
    }
    if (!steps) {
      onChange(clamp((value ?? min) + dir));
      return;
    }
    const index = roomStepIndex(value);
    onChange(steps[Math.max(0, Math.min(steps.length - 1, index + dir))]);
  };
  return (
    <div className={styles.field}>
      {label && <span className={styles.label}>{label}</span>}
      <div className={styles.stepper}>
        <button type="button" className={styles.stepBtn} aria-label="הוסף" onClick={() => shift(1)}>
          +
        </button>
        <span className={styles.stepValue}>
          <input
            className={styles.stepInput}
            inputMode={steps ? 'decimal' : 'numeric'}
            value={draft}
            placeholder={placeholder}
            size={Math.max(2, draft.length || (placeholder ? placeholder.length : 2))}
            onChange={e => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={e => e.key === 'Enter' && commit()}
          />
          {suffix && value != null && <span>{suffix}</span>}
        </span>
        <button type="button" className={styles.stepBtn} aria-label="הפחת" onClick={() => shift(-1)}>
          −
        </button>
      </div>
    </div>
  );
}

function QtyPills({value, onChange}) {
  return (
    <div className={styles.qtyRow}>
      {[1, 2, 3, 4].map(q => (
        <button
          key={q}
          type="button"
          className={`${styles.qty} ${value === q ? styles.qtySelected : ''}`}
          aria-pressed={value === q}
          onClick={() => onChange(q)}>
          <span className={styles.qtyDot} aria-hidden />
          {q}
        </button>
      ))}
    </div>
  );
}

function TextField({label, value, onChange, placeholder, autoFocus}) {
  return (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      <input
        className={styles.text}
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={e => onChange(e.target.value)}
      />
    </label>
  );
}

/** Two thumbs on one track; RTL like mobile (minimum on the right). */
function RangeSlider({min, max, step, lo, hi, onChange}) {
  const pct = v => ((v - min) / (max - min)) * 100;
  return (
    <div className={styles.range}>
      <span className={styles.rangeTrack}>
        <span className={styles.rangeFill} style={{right: `${pct(lo)}%`, left: `${100 - pct(hi)}%`}} />
      </span>
      <input
        type="range"
        aria-label="מינימום"
        min={min}
        max={max}
        step={step}
        value={lo}
        // Both thumbs at the top end: keep the minimum on top so it can be dragged back.
        style={lo >= max ? {zIndex: 1} : undefined}
        onChange={e => onChange(Math.min(Number(e.target.value), hi), hi)}
      />
      <input
        type="range"
        aria-label="מקסימום"
        min={min}
        max={max}
        step={step}
        value={hi}
        onChange={e => onChange(lo, Math.max(Number(e.target.value), lo))}
      />
    </div>
  );
}

function AreaInput({label, value, emptyValue, onChange, onDone}) {
  const [draft, setDraft] = useState(null);
  return (
    <label className={styles.area}>
      <span className={styles.srOnly}>{label}</span>
      <input
        inputMode="numeric"
        value={draft ?? String(value)}
        onFocus={e => {
          setDraft(String(value));
          e.target.select();
        }}
        onChange={e => {
          const next = digits(e.target.value).slice(0, 4);
          setDraft(next);
          onChange(next ? Math.min(AREA_FILTER_CAP, Number(next)) : emptyValue);
        }}
        onBlur={() => {
          setDraft(null);
          onDone();
        }}
      />
      {draft == null && value >= AREA_FILTER_CAP && <span>+</span>}
      <span>מ"ר</span>
    </label>
  );
}

/** Property size, 0 to 500+ m². */
function AreaRange({label, min, max, onChange}) {
  const sortBounds = () => {
    if (min > max) onChange(max, min);
  };
  return (
    <div className={styles.field}>
      <span className={styles.label}>{label}</span>
      <div className={styles.areaRow}>
        <AreaInput label="שטח מינימום" value={min} emptyValue={0} onChange={n => onChange(n, max)} onDone={sortBounds} />
        <span>-</span>
        <AreaInput
          label="שטח מקסימום"
          value={max}
          emptyValue={AREA_FILTER_CAP}
          onChange={n => onChange(min, n)}
          onDone={sortBounds}
        />
      </div>
      <RangeSlider min={0} max={AREA_FILTER_CAP} step={5} lo={Math.min(min, max)} hi={Math.max(min, max)} onChange={onChange} />
    </div>
  );
}

function Divider() {
  return <hr className={styles.divider} />;
}

/* ---------- sheets: each returns {body, save} where save() → value or null ---------- */

function useSearchSheet(value) {
  const [q, setQ] = useState(value || '');
  return {
    body: (
      <TextField
        label="מה לחפש?"
        value={q}
        onChange={setQ}
        placeholder="לדוגמה: דירת 4 חדרים בתל אביב עד 2 מיליון"
        autoFocus
      />
    ),
    save: () => q.trim() || null,
  };
}

function useCitySheet(value, category) {
  const c = Number(category);
  const isGlobal = c === 4;
  const isBnb = c === 5;
  const showImmediate = !isBnb && !isGlobal && c !== 7;
  const [country, setCountry] = useState(value?.country || '');
  const [city, setCity] = useState(value?.city || '');
  const [street, setStreet] = useState(value?.street || '');
  const [immediateEntry, setImmediateEntry] = useState(Boolean(value?.immediateEntry));
  const [regions, setRegions] = useState(value?.regions || []);
  const toggleRegion = id => setRegions(prev => (prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]));
  return {
    body: (
      <>
        {isGlobal && <TextField label="ארץ" value={country} onChange={setCountry} placeholder="הזן שם ארץ" />}
        <TextField label="עיר" value={city} onChange={setCity} placeholder="הזן שם עיר" autoFocus={!isGlobal} />
        <TextField label="רחוב" value={street} onChange={setStreet} placeholder="הזן שם רחוב" />
        {showImmediate && (
          <CheckRow label="כניסה מיידית" checked={immediateEntry} onToggle={() => setImmediateEntry(v => !v)} />
        )}
        {isBnb && (
          <div className={styles.field}>
            <span className={styles.label}>אזור</span>
            {BNB_REGIONS.map(r => (
              <CheckRow key={r.id} label={r.label} checked={regions.includes(r.id)} onToggle={() => toggleRegion(r.id)} />
            ))}
          </div>
        )}
      </>
    ),
    save: () => {
      const next = {
        country: isGlobal && country.trim() ? country.trim() : null,
        city: city.trim() || null,
        street: street.trim() || null,
        regions: isBnb && regions.length > 0 ? regions : null,
        immediateEntry: showImmediate && immediateEntry ? true : null,
      };
      return Object.values(next).some(v => v != null) ? next : null;
    },
  };
}

function useChoiceSheet(value, options) {
  const [selected, setSelected] = useState(Array.isArray(value) ? value : value ? [value] : []);
  const toggle = id => setSelected(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  return {
    body: options.map(o => (
      <CheckRow key={o.id} label={o.label} checked={selected.includes(o.id)} onToggle={() => toggle(o.id)} />
    )),
    save: () => (selected.length > 0 ? selected : null),
  };
}

function useRoomsSheet(value, category) {
  const isBnb = Number(category) === 5;
  const [area, setArea] = useState({min: value?.area ?? 0, max: value?.areaMax ?? AREA_FILTER_CAP});
  const [rooms, setRooms] = useState(() => {
    const initial = value?.rooms ?? null;
    return ROOM_STEPS.includes(initial) ? initial : nearestRoomStep(initial);
  });
  const [floor, setFloor] = useState(value?.floor ?? null);
  const [parkingOn, setParkingOn] = useState(value?.parking != null);
  const [parking, setParking] = useState(value?.parking ?? 1);
  const [balconyOn, setBalconyOn] = useState(value?.balcony != null);
  const [balcony, setBalcony] = useState(value?.balcony ?? 1);
  const [elevator, setElevator] = useState(Boolean(value?.elevator));
  const [mamad, setMamad] = useState(Boolean(value?.mamad));
  const [freeParking, setFreeParking] = useState(Boolean(value?.freeParking));
  return {
    body: (
      <>
        <Stepper label="מספר חדרים" value={rooms} steps={ROOM_STEPS} optional placeholder="הכל" onChange={setRooms} />
        <Stepper label="קומה" value={floor} optional placeholder="הכל" onChange={setFloor} />
        <CheckRow label={isBnb ? 'כמות חנייה' : 'חנייה'} checked={parkingOn} onToggle={() => setParkingOn(v => !v)} />
        {parkingOn && <QtyPills value={parking} onChange={setParking} />}
        <Divider />
        {!isBnb && (
          <>
            <CheckRow label="מרפסת" checked={balconyOn} onToggle={() => setBalconyOn(v => !v)} />
            {balconyOn && <QtyPills value={balcony} onChange={setBalcony} />}
            <Divider />
          </>
        )}
        {isBnb && (
          <>
            <CheckRow label="חנייה בחינם" checked={freeParking} onToggle={() => setFreeParking(v => !v)} />
            <Divider />
          </>
        )}
        <CheckRow label="מעלית" checked={elevator} onToggle={() => setElevator(v => !v)} />
        <Divider />
        <CheckRow label='ממ"ד' checked={mamad} onToggle={() => setMamad(v => !v)} />
        {!isBnb && (
          <>
            <Divider />
            <AreaRange label="שטח הנכס" min={area.min} max={area.max} onChange={(min, max) => setArea({min, max})} />
          </>
        )}
      </>
    ),
    save: () => {
      const next = {
        ...(isBnb ? {area: null, areaMax: null} : areaBoundsToFilter(area.min, area.max)),
        rooms,
        floor,
        parking: parkingOn ? parking : null,
        balcony: !isBnb && balconyOn ? balcony : null,
        elevator: elevator || null,
        mamad: mamad || null,
        freeParking: (isBnb && freeParking) || null,
      };
      return Object.values(next).some(v => v != null) ? next : null;
    },
  };
}

function useMeterSheet(value) {
  const [meter, setMeter] = useState(value ?? 50);
  return {
    body: <Stepper value={meter} suffix='מ"ר' min={1} max={999999} placeholder="ללא סינון" onChange={setMeter} />,
    save: () => meter,
  };
}

function useDonamSheet(value) {
  const [minDonam, setMin] = useState(value?.minDonam ?? 1);
  const [maxDonam, setMax] = useState(value?.maxDonam ?? 2);
  return {
    body: (
      <div className={styles.pair}>
        <Stepper label="מ-" value={minDonam} min={0} onChange={setMin} />
        <span className={styles.dash}>-</span>
        <Stepper label="עד" value={maxDonam} min={0} onChange={setMax} />
      </div>
    ),
    save: () => ({minDonam, maxDonam}),
  };
}

function useOfficeSheet(value) {
  const [v, setV] = useState({
    office: false,
    wholeFloor: false,
    sharedSpaces: false,
    minArea: 50,
    minRooms: 2,
    parking: false,
    elevator: false,
    mamad: false,
    ...value,
  });
  const set = (key, val) => setV(prev => ({...prev, [key]: val}));
  const flip = key => () => set(key, !v[key]);
  return {
    body: (
      <>
        <CheckRow label="משרד" checked={v.office} onToggle={flip('office')} />
        <CheckRow label="קומה שלמה" checked={v.wholeFloor} onToggle={flip('wholeFloor')} />
        <CheckRow label="חללים משותפים" checked={v.sharedSpaces} onToggle={flip('sharedSpaces')} />
        <Divider />
        <Stepper label="גודל המשרד" value={v.minArea} suffix="מ״ר" min={1} onChange={n => set('minArea', n)} />
        <Stepper label="מספר חדרים" value={v.minRooms} onChange={n => set('minRooms', n)} />
        <Divider />
        <CheckRow label="חניה" checked={v.parking} onToggle={flip('parking')} />
        <CheckRow label="מעלית" checked={v.elevator} onToggle={flip('elevator')} />
        <CheckRow label="ממ״ד" checked={v.mamad} onToggle={flip('mamad')} />
      </>
    ),
    save: () => v,
  };
}

function usePreferencesSheet(value) {
  const [v, setV] = useState({
    gender: 'female',
    ageMin: 20,
    ageMax: 40,
    nonSmoker: false,
    students: false,
    stableJob: false,
    occasionalJob: false,
    immediateEntry: false,
    ...value,
  });
  const set = (key, val) => setV(prev => ({...prev, [key]: val}));
  const flip = key => () => set(key, !v[key]);
  return {
    body: (
      <>
        <span className={styles.label}>מין</span>
        <div className={styles.genderRow}>
          {[
            ['female', 'אישה'],
            ['male', 'גבר'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={v.gender === id}
              className={`${styles.gender} ${v.gender === id ? styles.genderSelected : ''}`}
              onClick={() => set('gender', id)}>
              {label}
              <span className={styles.qtyDot} aria-hidden />
            </button>
          ))}
        </div>
        <Divider />
        <span className={styles.label}>גיל מועדף</span>
        <div className={styles.rangeValues}>
          <span>{v.ageMin}</span>
          <span className={styles.rangeSep} />
          <span>{v.ageMax}</span>
        </div>
        <RangeSlider min={18} max={100} step={1} lo={v.ageMin} hi={v.ageMax} onChange={(lo, hi) => setV(p => ({...p, ageMin: lo, ageMax: hi}))} />
        <Divider />
        <CheckRow label="ללא מעשנים" checked={v.nonSmoker} onToggle={flip('nonSmoker')} />
        <CheckRow label="סטודנטים" checked={v.students} onToggle={flip('students')} />
        <CheckRow label="בעלי עבודה מסודרת" checked={v.stableJob} onToggle={flip('stableJob')} />
        <CheckRow label="בעלי עבודה מזדמנת" checked={v.occasionalJob} onToggle={flip('occasionalJob')} />
        <CheckRow label="כניסה מיידית" checked={v.immediateEntry} onToggle={flip('immediateEntry')} />
      </>
    ),
    save: () => v,
  };
}

function MoneyInput({label, value, onChange}) {
  return (
    <label className={styles.money}>
      <span className={styles.srOnly}>{label}</span>
      <span className={styles.moneyPrefix}>₪</span>
      <input inputMode="numeric" placeholder="0" value={formatMoney(value)} onChange={e => onChange(digits(e.target.value))} />
    </label>
  );
}

function usePriceSheet(value, category) {
  const isBnb = Number(category) === 5;
  const {cap, step, defaultMax} = priceLimits(category);
  const [minPrice, setMin] = useState(value?.minPrice ?? 0);
  const [maxPrice, setMax] = useState(value?.maxPrice ?? defaultMax);
  const [checkInDate, setCheckIn] = useState(value?.checkInDate || '');
  const [checkOutDate, setCheckOut] = useState(value?.checkOutDate || '');
  const [freeCancellation, setFreeCancellation] = useState(Boolean(value?.freeCancellation));
  const [hotDealOnly, setHotDealOnly] = useState(Boolean(value?.hotDealOnly));
  const clampNum = s => Math.max(0, Math.min(cap, Number(s || 0)));
  return {
    body: (
      <>
        <div className={styles.pair}>
          <MoneyInput label="מחיר מינימום" value={minPrice} onChange={s => setMin(clampNum(s))} />
          <span className={styles.dash}>-</span>
          <MoneyInput label="מחיר מקסימום" value={maxPrice} onChange={s => setMax(clampNum(s))} />
        </div>
        <RangeSlider
          min={0}
          max={cap}
          step={step}
          lo={Math.min(minPrice, maxPrice)}
          hi={Math.max(minPrice, maxPrice)}
          onChange={(lo, hi) => {
            setMin(lo);
            setMax(hi);
          }}
        />
        <div className={styles.rangeEnds}>
          <span>₪0</span>
          <span>+₪{formatMoney(cap)}</span>
        </div>
        {isBnb && (
          <>
            <Divider />
            <div className={styles.pair}>
              <label className={styles.field}>
                <span className={styles.label}>צ׳ק אין</span>
                <input type="date" className={styles.text} value={checkInDate} onChange={e => setCheckIn(e.target.value)} />
              </label>
              <label className={styles.field}>
                <span className={styles.label}>צ׳ק אאוט</span>
                <input type="date" className={styles.text} value={checkOutDate} onChange={e => setCheckOut(e.target.value)} />
              </label>
            </div>
            <CheckRow label="ביטול ללא קנס" checked={freeCancellation} onToggle={() => setFreeCancellation(v => !v)} />
            <CheckRow label="דיל משתלם" checked={hotDealOnly} onToggle={() => setHotDealOnly(v => !v)} />
          </>
        )}
      </>
    ),
    save: () => ({
      minPrice: Math.min(minPrice, maxPrice),
      maxPrice: Math.max(minPrice, maxPrice),
      ...(isBnb && {
        checkInDate: checkInDate || null,
        checkOutDate: checkOutDate || null,
        freeCancellation,
        hotDealOnly,
      }),
    }),
  };
}

const asSheet = useSheet =>
  function Sheet({value, category, saveRef}) {
    const sheet = useSheet(value, category);
    saveRef.current = sheet.save;
    return sheet.body;
  };

const SHEETS = {
  search: asSheet(useSearchSheet),
  city: asSheet(useCitySheet),
  apartmentType: asSheet((value, category) => useChoiceSheet(value, apartmentTypeOptions(category))),
  type: asSheet((value, category) => useChoiceSheet(value, typeOptions(category))),
  office: asSheet(useOfficeSheet),
  rooms: asSheet(useRoomsSheet),
  meter: asSheet(useMeterSheet),
  donam: asSheet(useDonamSheet),
  preferences: asSheet(usePreferencesSheet),
  price: asSheet(usePriceSheet),
};

/**
 * Desktop counterpart of the mobile filter sheets, docked over the left side of the feed
 * (Figma 1238:203559 "piai panel"): same controls, gold "שמור" and "נקה" (clear saves null).
 */
export default function FilterPopup({
  kind,
  title,
  icon,
  iconMask = false,
  value,
  category,
  onSave,
  onClose,
  keepOpenOnSave = false,
  loading = false,
  loadingMessage = '',
}) {
  const saveRef = useRef(() => null);
  const Sheet = SHEETS[kind];
  const heading = title || TITLES[kind];

  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = () => {
    if (loading) return;
    const next = saveRef.current();
    onSave(next);
    if (!keepOpenOnSave || next == null) onClose();
  };

  return (
    <>
      <div className={styles.backdrop} onClick={onClose} aria-hidden />
      <section
        className={styles.popup}
        role="dialog"
        aria-label={heading}
        onKeyDown={e => {
          if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type !== 'range') save();
        }}>
        <header className={styles.header}>
          <span className={styles.headerSpacer} aria-hidden />
          <div className={styles.heading}>
            {icon && (
              <span className={styles.headingIcon}>
                {iconMask ? (
                  <span className={styles.headingIconMask} style={{'--icon': `url("${icon}")`}} aria-hidden />
                ) : (
                  <img src={icon} alt="" />
                )}
              </span>
            )}
            <h2 className={styles.title}>{heading}</h2>
          </div>
          <button type="button" className={styles.close} aria-label="סגור" onClick={onClose}>
            <img src={iconClose} alt="" />
          </button>
        </header>
        <div className={styles.slot}>
          <div className={styles.topDivider} aria-hidden>
            <img src={divider} alt="" />
          </div>
          <div className={styles.body} aria-busy={loading}>
            <Sheet value={value} category={category} saveRef={saveRef} />
            {loading && (
              <div className={styles.loading} role="status">
                <span className={styles.spinner} aria-hidden />
                <span className={styles.loadingText} dir="auto">
                  {loadingMessage || 'מחפש...'}
                </span>
              </div>
            )}
          </div>
        </div>
        <footer className={styles.footer}>
          <button type="button" className={styles.save} onClick={save} disabled={loading}>
            {loading ? 'מחפש...' : 'שמור'}
          </button>
          <button
            type="button"
            className={styles.clear}
            disabled={loading}
            onClick={() => {
              onSave(null);
              onClose();
            }}>
            נקה
          </button>
        </footer>
      </section>
    </>
  );
}
