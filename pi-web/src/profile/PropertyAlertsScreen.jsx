import {useCallback, useEffect, useMemo, useState} from 'react';
import {mdiBellRingOutline, mdiChevronLeft, mdiClose, mdiImageOutline, mdiMapMarker, mdiPencilOutline} from '@mdi/js';
import MdiIcon from '../publish/MdiIcon';
import {getListings, getPropertyAlerts, savePropertyAlerts} from '../api/client';
import favStyles from './FavoritesScreen.module.css';
import styles from './PropertyAlertsScreen.module.css';

/**
 * "עדכון נכסים חדשים" (brokers): choose criteria, see the published ads that match them
 * (same cards as favorites), and get every new match as a Pi chat message — no email.
 */

const FALLBACK_OPTIONS = [
  {id: 10, label: 'דירות'},
  {id: 1, label: 'חדש מקבלן'},
  {id: 12, label: 'יוקרה'},
  {id: 2, label: 'משרדים'},
  {id: 8, label: 'מסחר'},
  {id: 7, label: 'קרקעות'},
  {id: 5, label: 'BNB'},
  {id: 3, label: 'שותפים'},
  {id: 6, label: 'מגזר דתי'},
  {id: 4, label: 'גלובל'},
];

const PURPOSES = [
  {id: null, label: 'הכל'},
  {id: 'sale', label: 'למכירה'},
  {id: 'rent', label: 'להשכרה'},
];

const ROOM_OPTIONS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8];

const EMPTY_CRITERIA = {
  purpose: null,
  cities: [],
  roomsMin: null,
  roomsMax: null,
  priceMin: null,
  priceMax: null,
  areaMin: null,
  areaMax: null,
};

const digits = value => String(value ?? '').replace(/[^\d]/g, '');
const toNum = value => {
  const n = Number(digits(value));
  return Number.isFinite(n) && n > 0 ? n : null;
};
const fmt = n => (n == null ? '' : Number(n).toLocaleString('en-US'));

const formatPrice = item => {
  const n = item.price != null ? Number(item.price) : item.price_per_night != null ? Number(item.price_per_night) : null;
  if (n == null || Number.isNaN(n) || n <= 0) return '—';
  return `₪${Math.round(n).toLocaleString('en-US')}`;
};

const listingAddress = item => (item.address || item.land_address || '').trim() || 'מיקום לא זמין';

const listingFacts = item => {
  const rooms = Number(item.rooms);
  const area = Number(item.area);
  return [
    item.purpose === 'rent' ? 'להשכרה' : item.purpose === 'sale' ? 'למכירה' : '',
    Number.isFinite(rooms) && rooms > 0 ? `${rooms} חד׳` : '',
    Number.isFinite(area) && area > 0 ? `${area} מ״ר` : '',
  ]
    .filter(Boolean)
    .join(' · ');
};

function rangeText(min, max, unit = '') {
  if (min != null && max != null) return `${fmt(min)}–${fmt(max)}${unit}`;
  if (min != null) return `מ־${fmt(min)}${unit}`;
  if (max != null) return `עד ${fmt(max)}${unit}`;
  return '';
}

function criteriaSummary(categories, criteria, options) {
  const parts = [];
  const labels = categories.map(id => options.find(o => Number(o.id) === id)?.label).filter(Boolean);
  parts.push(labels.length ? labels.join(', ') : 'כל הקטגוריות');
  if (criteria.purpose) parts.push(criteria.purpose === 'rent' ? 'להשכרה' : 'למכירה');
  if (criteria.cities.length) parts.push(criteria.cities.join(', '));
  const rooms = rangeText(criteria.roomsMin, criteria.roomsMax, ' חד׳');
  if (rooms) parts.push(rooms);
  const price = rangeText(criteria.priceMin, criteria.priceMax, ' ₪');
  if (price) parts.push(price);
  const area = rangeText(criteria.areaMin, criteria.areaMax, ' מ״ר');
  if (area) parts.push(area);
  return parts;
}

function RangeInputs({label, unit, min, max, onChange, placeholderMin = 'מ־', placeholderMax = 'עד'}) {
  return (
    <div className={styles.field}>
      <p className={styles.fieldLabel}>
        {label}
        {unit ? <span className={styles.unit}>{unit}</span> : null}
      </p>
      <div className={styles.rangeRow}>
        <input
          className={styles.input}
          inputMode="numeric"
          placeholder={placeholderMin}
          value={fmt(min)}
          onChange={e => onChange(toNum(e.target.value), max)}
        />
        <span className={styles.dash}>—</span>
        <input
          className={styles.input}
          inputMode="numeric"
          placeholder={placeholderMax}
          value={fmt(max)}
          onChange={e => onChange(min, toNum(e.target.value))}
        />
      </div>
    </div>
  );
}

function RoomsSelect({min, max, onChange}) {
  const select = (value, which) => {
    const n = value === '' ? null : Number(value);
    onChange(which === 'min' ? n : min, which === 'max' ? n : max);
  };
  return (
    <div className={styles.field}>
      <p className={styles.fieldLabel}>חדרים</p>
      <div className={styles.rangeRow}>
        <select className={styles.input} value={min ?? ''} onChange={e => select(e.target.value, 'min')} aria-label="חדרים מינימום">
          <option value="">מ־</option>
          {ROOM_OPTIONS.map(n => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <span className={styles.dash}>—</span>
        <select className={styles.input} value={max ?? ''} onChange={e => select(e.target.value, 'max')} aria-label="חדרים מקסימום">
          <option value="">עד</option>
          {ROOM_OPTIONS.map(n => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export default function PropertyAlertsScreen({currentUser, onClose, onOpenListing}) {
  const subscriptionId = currentUser?.id != null ? String(currentUser.id) : '';
  const [options, setOptions] = useState(FALLBACK_OPTIONS);
  const [enabled, setEnabled] = useState(true);
  const [categories, setCategories] = useState([]);
  const [criteria, setCriteria] = useState(EMPTY_CRITERIA);
  const [cityDraft, setCityDraft] = useState('');
  const [editing, setEditing] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [savedNote, setSavedNote] = useState('');
  const [matches, setMatches] = useState([]);
  const [matchesLoading, setMatchesLoading] = useState(false);

  const loadMatches = useCallback(async () => {
    if (!subscriptionId) return;
    setMatchesLoading(true);
    try {
      const res = await getListings({status: 'published', user_id: subscriptionId, alert_matches_for: subscriptionId});
      setMatches(Array.isArray(res?.listings) ? res.listings : []);
    } catch {
      setMatches([]);
    } finally {
      setMatchesLoading(false);
    }
  }, [subscriptionId]);

  useEffect(() => {
    let cancelled = false;
    getPropertyAlerts(subscriptionId)
      .then(data => {
        if (cancelled || !data?.success) return;
        if (Array.isArray(data.options) && data.options.length) setOptions(data.options);
        setCategories(Array.isArray(data.categories) ? data.categories.map(Number) : []);
        const saved = {...EMPTY_CRITERIA, ...(data.criteria || {})};
        setCriteria(saved);
        const neverSet =
          data.enabled !== true &&
          !(Array.isArray(data.categories) && data.categories.length) &&
          !Object.values(saved).some(v => (Array.isArray(v) ? v.length : v != null));
        // First visit: switched on, form open. Saved before: show the summary and the matches.
        setEnabled(data.enabled === true || neverSet);
        setEditing(data.enabled !== true);
        if (data.enabled === true) loadMatches();
      })
      .catch(err => {
        if (!cancelled) setError(err.message || 'לא הצלחנו לטעון את ההגדרות');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subscriptionId, loadMatches]);

  useEffect(() => {
    const onKey = e => {
      if (e.key !== 'Escape' || document.querySelector('[data-account-modal]')) return;
      e.stopPropagation();
      onClose?.();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const set = patch => setCriteria(c => ({...c, ...patch}));
  const toggleCategory = id =>
    setCategories(list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]));
  const addCity = () => {
    const city = cityDraft.trim();
    if (!city) return;
    setCriteria(c =>
      c.cities.some(x => x.toLowerCase() === city.toLowerCase()) || c.cities.length >= 12
        ? c
        : {...c, cities: [...c.cities, city]},
    );
    setCityDraft('');
  };
  const removeCity = city => setCriteria(c => ({...c, cities: c.cities.filter(x => x !== city)}));

  const onSave = async () => {
    setSaving(true);
    setError('');
    setSavedNote('');
    const pendingCity = cityDraft.trim();
    const nextCriteria =
      pendingCity && !criteria.cities.includes(pendingCity)
        ? {...criteria, cities: [...criteria.cities, pendingCity]}
        : criteria;
    try {
      const data = await savePropertyAlerts({subscriptionId, enabled, categories, criteria: nextCriteria});
      if (!data?.success) throw new Error(data?.error || 'השמירה נכשלה');
      setCityDraft('');
      if (data.criteria) setCriteria({...EMPTY_CRITERIA, ...data.criteria});
      setEditing(false);
      setSavedNote(enabled ? 'נשמר! כל נכס חדש שמתאים יישלח אליך בצ׳אט פאי.' : 'העדכונים כבויים.');
      if (enabled) loadMatches();
      else setMatches([]);
    } catch (err) {
      setError(err.message || 'השמירה נכשלה');
    } finally {
      setSaving(false);
    }
  };

  const summary = useMemo(() => criteriaSummary(categories, criteria, options), [categories, criteria, options]);

  return (
    <div className={favStyles.screen} dir="rtl">
      <header className={favStyles.header}>
        <button type="button" className={favStyles.backBtn} onClick={onClose} aria-label="חזרה">
          <MdiIcon path={mdiChevronLeft} size={36} color="#fff" />
        </button>
        <h1 className={`${favStyles.title} ${styles.title}`}>עדכון נכסים חדשים</h1>
        <span className={favStyles.backBtn} />
      </header>

      <div className={`${favStyles.list} ${styles.scroll}`}>
        {loading ? (
          <p className={favStyles.empty}>טוען...</p>
        ) : (
          <>
            <section className={styles.card}>
              <button
                type="button"
                className={styles.toggle}
                aria-pressed={enabled}
                onClick={() => setEnabled(v => !v)}>
                <span className={enabled ? styles.trackOn : styles.track}>
                  <span className={enabled ? styles.knobOn : styles.knob} />
                </span>
                <span className={styles.toggleText}>
                  <strong>קבלת עדכונים בצ׳אט פאי</strong>
                  <small>הודעה מ״עדכון נכסים חדשים״ על כל נכס שמתאים</small>
                </span>
              </button>

              {editing ? (
                <>
                  <div className={styles.field}>
                    <p className={styles.fieldLabel}>קטגוריות</p>
                    <div className={styles.chips}>
                      <button
                        type="button"
                        className={categories.length === 0 ? styles.chipOn : styles.chip}
                        onClick={() => setCategories([])}>
                        הכל
                      </button>
                      {options.map(o => {
                        const id = Number(o.id);
                        const on = categories.includes(id);
                        return (
                          <button
                            key={id}
                            type="button"
                            className={on ? styles.chipOn : styles.chip}
                            aria-pressed={on}
                            onClick={() => toggleCategory(id)}>
                            {o.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className={styles.field}>
                    <p className={styles.fieldLabel}>סוג עסקה</p>
                    <div className={styles.segment}>
                      {PURPOSES.map(p => (
                        <button
                          key={p.label}
                          type="button"
                          className={criteria.purpose === p.id ? styles.segmentOn : styles.segmentBtn}
                          onClick={() => set({purpose: p.id})}>
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={styles.field}>
                    <p className={styles.fieldLabel}>מיקום</p>
                    <div className={styles.cityRow}>
                      <input
                        className={styles.input}
                        placeholder="עיר / שכונה / רחוב"
                        value={cityDraft}
                        onChange={e => setCityDraft(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCity();
                          }
                        }}
                      />
                      <button type="button" className={styles.addBtn} onClick={addCity} disabled={!cityDraft.trim()}>
                        הוסף
                      </button>
                    </div>
                    {criteria.cities.length ? (
                      <div className={styles.chips}>
                        {criteria.cities.map(city => (
                          <span key={city} className={styles.cityChip}>
                            {city}
                            <button type="button" onClick={() => removeCity(city)} aria-label={`הסר ${city}`}>
                              <MdiIcon path={mdiClose} size={16} color="#1e1d27" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : (
                      <p className={styles.hint}>בלי מיקום — מכל הארץ</p>
                    )}
                  </div>

                  <RoomsSelect
                    min={criteria.roomsMin}
                    max={criteria.roomsMax}
                    onChange={(roomsMin, roomsMax) => set({roomsMin, roomsMax})}
                  />
                  <RangeInputs
                    label="מחיר"
                    unit="₪"
                    min={criteria.priceMin}
                    max={criteria.priceMax}
                    onChange={(priceMin, priceMax) => set({priceMin, priceMax})}
                  />
                  <RangeInputs
                    label="שטח"
                    unit="מ״ר"
                    min={criteria.areaMin}
                    max={criteria.areaMax}
                    onChange={(areaMin, areaMax) => set({areaMin, areaMax})}
                  />

                  {error ? <p className={styles.error}>{error}</p> : null}
                  <button type="button" className={styles.save} onClick={onSave} disabled={saving}>
                    {saving ? 'שומר…' : enabled ? 'שמירה והפעלה' : 'שמירה'}
                  </button>
                </>
              ) : (
                <>
                  <div className={styles.summary}>
                    {summary.map(part => (
                      <span key={part} className={styles.summaryChip}>
                        {part}
                      </span>
                    ))}
                  </div>
                  {savedNote ? <p className={styles.saved}>{savedNote}</p> : null}
                  {error ? <p className={styles.error}>{error}</p> : null}
                  <div className={styles.summaryActions}>
                    <button type="button" className={styles.editBtn} onClick={() => setEditing(true)}>
                      <MdiIcon path={mdiPencilOutline} size={18} color="#FFC40A" />
                      עריכת קריטריונים
                    </button>
                    {!enabled ? (
                      <button type="button" className={styles.editBtn} onClick={onSave} disabled={saving}>
                        שמירה
                      </button>
                    ) : null}
                  </div>
                </>
              )}
            </section>

            {!editing && enabled ? (
              <>
                <div className={styles.listHead}>
                  <MdiIcon path={mdiBellRingOutline} size={22} color="#FFC40A" />
                  <h2>נכסים שמתאימים לך</h2>
                  {!matchesLoading ? <span className={styles.count}>{matches.length}</span> : null}
                </div>
                {matchesLoading ? (
                  <p className={favStyles.empty}>טוען...</p>
                ) : matches.length === 0 ? (
                  <div className={favStyles.emptyBlock}>
                    <p className={favStyles.empty}>עדיין אין נכסים שמתאימים</p>
                    <p className={favStyles.emptyHint}>ברגע שיעלה נכס מתאים הוא יופיע כאן ויישלח אליך בצ׳אט</p>
                  </div>
                ) : (
                  matches.map(item => {
                    const imgs = Array.isArray(item.listing_images) ? item.listing_images : [];
                    const uri =
                      imgs[0]?.image_url || item.main_image_url || (Array.isArray(item.image_urls) && item.image_urls[0]) || null;
                    const facts = listingFacts(item);
                    return (
                      <div key={item.id} className={favStyles.swipeOuter}>
                        <div className={favStyles.swipeFront}>
                          <article
                            className={favStyles.card}
                            role="button"
                            tabIndex={0}
                            style={{cursor: 'pointer'}}
                            onClick={() => onOpenListing?.(item)}
                            onKeyDown={e => {
                              if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                                e.preventDefault();
                                onOpenListing?.(item);
                              }
                            }}>
                            <div className={favStyles.imageWrap}>
                              {uri ? (
                                <img src={uri} alt="" />
                              ) : (
                                <MdiIcon path={mdiImageOutline} size={40} color="rgba(255,255,255,0.35)" />
                              )}
                            </div>
                            <div className={favStyles.textCol}>
                              <h2>{formatPrice(item)}</h2>
                              {facts ? <p className={styles.facts}>{facts}</p> : null}
                              <p className={favStyles.addr}>
                                <span>{listingAddress(item)}</span>
                                <MdiIcon path={mdiMapMarker} size={18} color="#FFC40A" />
                              </p>
                              <button
                                type="button"
                                className={favStyles.cta}
                                onClick={e => {
                                  e.stopPropagation();
                                  onOpenListing?.(item);
                                }}>
                                צפה במודעה
                              </button>
                            </div>
                          </article>
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
