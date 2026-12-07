import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import {MaterialCommunityIcons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {getListings, getPropertyAlerts, savePropertyAlerts} from '../utils/api';
import {flexStart} from '../utils/rtlLayout';

/**
 * "עדכון נכסים חדשים" (brokers): choose criteria, see the published ads that match them
 * (same cards as Favorites), and get every new match as a Pi chat message — no email.
 * Keep in sync with pi-web/src/profile/PropertyAlertsScreen.jsx.
 */

const BG = '#1E1D27';
const CARD_BG = '#2B2A39';
const CARD_BORDER = '#373548';
const BUTTON_BG = '#4D4966';
const GOLD = '#FFC40A';
const MUTED = '#8F8BA5';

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

const toNum = (value, allowDecimal = false) => {
  const cleaned = String(value ?? '').replace(allowDecimal ? /[^\d.]/g : /[^\d]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const fmt = n => (n == null ? '' : Number(n).toLocaleString('en-US'));

const formatPrice = item => {
  const n =
    item.price != null ? Number(item.price) : item.price_per_night != null ? Number(item.price_per_night) : null;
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

function RangeInputs({label, unit, min, max, onChange, decimal = false}) {
  const show = n => (n == null ? '' : decimal ? String(n) : fmt(n));
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>
        {label}
        {unit ? <Text style={styles.unit}>{`  ${unit}`}</Text> : null}
      </Text>
      <View style={styles.rangeRow}>
        <TextInput
          style={styles.input}
          keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
          placeholder="מ־"
          placeholderTextColor={MUTED}
          value={show(min)}
          onChangeText={t => onChange(toNum(t, decimal), max)}
        />
        <Text style={styles.dash}>—</Text>
        <TextInput
          style={styles.input}
          keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
          placeholder="עד"
          placeholderTextColor={MUTED}
          value={show(max)}
          onChangeText={t => onChange(min, toNum(t, decimal))}
        />
      </View>
    </View>
  );
}

export default function PropertyAlertsScreen({currentUser, onClose, onOpenListing}) {
  const insets = useSafeAreaInsets();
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
      const res = await getListings({
        status: 'published',
        user_id: subscriptionId,
        alert_matches_for: subscriptionId,
      });
      setMatches(Array.isArray(res?.listings) ? res.listings : []);
    } catch {
      setMatches([]);
    } finally {
      setMatchesLoading(false);
    }
  }, [subscriptionId]);

  useEffect(() => {
    if (!subscriptionId) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    getPropertyAlerts(subscriptionId)
      .then(data => {
        if (cancelled || !data?.success) return;
        if (Array.isArray(data.options) && data.options.length) setOptions(data.options);
        const cats = Array.isArray(data.categories) ? data.categories.map(Number) : [];
        const saved = {...EMPTY_CRITERIA, ...(data.criteria || {})};
        setCategories(cats);
        setCriteria(saved);
        const neverSet =
          data.enabled !== true &&
          cats.length === 0 &&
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

  const renderMatch = item => {
    const imgs = Array.isArray(item.listing_images) ? item.listing_images : [];
    const uri =
      imgs[0]?.image_url || item.main_image_url || (Array.isArray(item.image_urls) && item.image_urls[0]) || null;
    const facts = listingFacts(item);
    return (
      <TouchableOpacity
        key={item.id}
        activeOpacity={0.9}
        style={styles.matchCard}
        onPress={() => onOpenListing?.(item)}>
        <View style={styles.row}>
          <View style={styles.imageWrap}>
            {uri ? (
              <Image source={{uri}} style={styles.thumb} resizeMode="cover" />
            ) : (
              <View style={[styles.thumb, styles.thumbPlaceholder]}>
                <MaterialCommunityIcons name="image-outline" size={36} color="rgba(255,255,255,0.35)" />
              </View>
            )}
          </View>
          <View style={styles.textCol}>
            <Text style={styles.title} numberOfLines={1}>
              {formatPrice(item)}
            </Text>
            {facts ? (
              <Text style={styles.facts} numberOfLines={1}>
                {facts}
              </Text>
            ) : null}
            <View style={styles.addrRow}>
              <Text style={styles.address} numberOfLines={1}>
                {listingAddress(item)}
              </Text>
              <Image
                source={require('../assets/liked-ads/location.png')}
                style={styles.locationIcon}
                resizeMode="contain"
              />
            </View>
            <TouchableOpacity activeOpacity={0.85} style={styles.ctaBtn} onPress={() => onOpenListing?.(item)}>
              <Text style={styles.ctaText}>צפה במודעה</Text>
            </TouchableOpacity>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.root}>
      <View style={[styles.topBar, {paddingTop: insets.top + (Platform.OS === 'web' ? 8 : 2)}]}>
        <Pressable onPress={onClose} style={styles.backBtn} hitSlop={12} accessibilityRole="button" accessibilityLabel="חזרה">
          <MaterialCommunityIcons name="chevron-left" size={28} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.screenTitle}>עדכון נכסים חדשים</Text>
        <View style={styles.backBtn} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={GOLD} />
        </View>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.scrollContent, {paddingBottom: insets.bottom + 40}]}
          keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Pressable style={styles.toggle} onPress={() => setEnabled(v => !v)} accessibilityRole="switch" accessibilityState={{checked: enabled}}>
              <View style={[styles.track, enabled && styles.trackOn]}>
                <View style={[styles.knob, enabled && styles.knobOn]} />
              </View>
              <View style={styles.toggleText}>
                <Text style={styles.toggleTitle}>קבלת עדכונים בצ׳אט פאי</Text>
                <Text style={styles.toggleSub}>הודעה מ״עדכון נכסים חדשים״ על כל נכס שמתאים</Text>
              </View>
            </Pressable>

            {editing ? (
              <>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>קטגוריות</Text>
                  <View style={styles.chips}>
                    <TouchableOpacity
                      style={[styles.chip, categories.length === 0 && styles.chipOn]}
                      onPress={() => setCategories([])}>
                      <Text style={[styles.chipText, categories.length === 0 && styles.chipTextOn]}>הכל</Text>
                    </TouchableOpacity>
                    {options.map(o => {
                      const id = Number(o.id);
                      const on = categories.includes(id);
                      return (
                        <TouchableOpacity key={id} style={[styles.chip, on && styles.chipOn]} onPress={() => toggleCategory(id)}>
                          <Text style={[styles.chipText, on && styles.chipTextOn]}>{o.label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>סוג עסקה</Text>
                  <View style={styles.segment}>
                    {PURPOSES.map(p => {
                      const on = criteria.purpose === p.id;
                      return (
                        <TouchableOpacity key={p.label} style={[styles.segmentBtn, on && styles.segmentOn]} onPress={() => set({purpose: p.id})}>
                          <Text style={[styles.segmentText, on && styles.segmentTextOn]}>{p.label}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>מיקום</Text>
                  <View style={styles.rangeRow}>
                    <TextInput
                      style={styles.input}
                      placeholder="עיר / שכונה / רחוב"
                      placeholderTextColor={MUTED}
                      value={cityDraft}
                      onChangeText={setCityDraft}
                      onSubmitEditing={addCity}
                      returnKeyType="done"
                    />
                    <TouchableOpacity
                      style={[styles.addBtn, !cityDraft.trim() && styles.disabled]}
                      onPress={addCity}
                      disabled={!cityDraft.trim()}>
                      <Text style={styles.addBtnText}>הוסף</Text>
                    </TouchableOpacity>
                  </View>
                  {criteria.cities.length ? (
                    <View style={styles.chips}>
                      {criteria.cities.map(city => (
                        <View key={city} style={styles.cityChip}>
                          <Text style={styles.cityChipText}>{city}</Text>
                          <TouchableOpacity style={styles.cityChipX} onPress={() => removeCity(city)} hitSlop={8}>
                            <MaterialCommunityIcons name="close" size={14} color={BG} />
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.hint}>בלי מיקום — מכל הארץ</Text>
                  )}
                </View>

                <RangeInputs
                  label="חדרים"
                  decimal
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

                {error ? <Text style={styles.error}>{error}</Text> : null}
                <TouchableOpacity activeOpacity={0.85} onPress={onSave} disabled={saving}>
                  <LinearGradient
                    colors={['#FEE787', '#BD9947', '#FEE787']}
                    start={{x: 0.5, y: 0}}
                    end={{x: 0.5, y: 1}}
                    style={[styles.save, saving && styles.disabled]}>
                    <Text style={styles.saveText}>{saving ? 'שומר…' : enabled ? 'שמירה והפעלה' : 'שמירה'}</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View style={styles.chips}>
                  {summary.map(part => (
                    <View key={part} style={styles.summaryChip}>
                      <Text style={styles.summaryChipText}>{part}</Text>
                    </View>
                  ))}
                </View>
                {savedNote ? <Text style={styles.saved}>{savedNote}</Text> : null}
                {error ? <Text style={styles.error}>{error}</Text> : null}
                <View style={styles.summaryActions}>
                  <TouchableOpacity style={styles.editBtn} onPress={() => setEditing(true)}>
                    <MaterialCommunityIcons name="pencil-outline" size={16} color={GOLD} />
                    <Text style={styles.editBtnText}>עריכת קריטריונים</Text>
                  </TouchableOpacity>
                  {!enabled ? (
                    <TouchableOpacity style={styles.editBtn} onPress={onSave} disabled={saving}>
                      <Text style={styles.editBtnText}>שמירה</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </>
            )}
          </View>

          {!editing && enabled ? (
            <>
              <View style={styles.listHead}>
                <MaterialCommunityIcons name="bell-ring-outline" size={20} color={GOLD} />
                <Text style={styles.listTitle}>נכסים שמתאימים לך</Text>
                {!matchesLoading ? (
                  <View style={styles.count}>
                    <Text style={styles.countText}>{matches.length}</Text>
                  </View>
                ) : null}
              </View>
              {matchesLoading ? (
                <ActivityIndicator color={GOLD} style={{marginTop: 24}} />
              ) : matches.length === 0 ? (
                <View style={styles.emptyBlock}>
                  <Text style={styles.emptyText}>עדיין אין נכסים שמתאימים</Text>
                  <Text style={styles.emptyHint}>ברגע שיעלה נכס מתאים הוא יופיע כאן ויישלח אליך בצ׳אט</Text>
                </View>
              ) : (
                matches.map(renderMatch)
              )}
            </>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG,
    width: '100%',
    maxWidth: 414,
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 8,
    backgroundColor: BG,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  screenTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontFamily: 'Rubik-Medium',
  },
  center: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  scroll: {flex: 1},
  scrollContent: {paddingHorizontal: 14, paddingTop: 4},
  card: {
    gap: 18,
    marginBottom: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 16,
    backgroundColor: CARD_BG,
  },
  toggle: {flexDirection: 'row', alignItems: 'center', gap: 12},
  toggleText: {flex: 1, alignItems: flexStart, gap: 2},
  toggleTitle: {color: '#FFFFFF', fontSize: 16, fontFamily: 'Rubik-Medium', textAlign: 'left'},
  toggleSub: {color: '#B9B6C8', fontSize: 13, fontFamily: 'Rubik-Regular', textAlign: 'left'},
  track: {
    width: 46,
    height: 26,
    borderRadius: 13,
    backgroundColor: BUTTON_BG,
    justifyContent: 'center',
    paddingHorizontal: 3,
    alignItems: 'flex-start',
  },
  trackOn: {backgroundColor: GOLD, alignItems: 'flex-end'},
  knob: {width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF'},
  knobOn: {},
  field: {gap: 8},
  fieldLabel: {color: '#D2D0DC', fontSize: 15, fontFamily: 'Rubik-Medium', textAlign: 'left'},
  unit: {color: MUTED, fontSize: 13, fontFamily: 'Rubik-Regular'},
  hint: {color: MUTED, fontSize: 13, fontFamily: 'Rubik-Regular', textAlign: 'left'},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {
    height: 34,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: BUTTON_BG,
    borderRadius: 999,
    justifyContent: 'center',
  },
  chipOn: {borderColor: GOLD, backgroundColor: 'rgba(255,196,10,0.16)'},
  chipText: {color: '#FFFFFF', fontSize: 14, fontFamily: 'Rubik-Regular'},
  chipTextOn: {color: GOLD},
  segment: {flexDirection: 'row', padding: 3, borderRadius: 999, backgroundColor: BG},
  segmentBtn: {flex: 1, height: 34, borderRadius: 999, alignItems: 'center', justifyContent: 'center'},
  segmentOn: {backgroundColor: GOLD},
  segmentText: {color: '#D2D0DC', fontSize: 14, fontFamily: 'Rubik-Regular'},
  segmentTextOn: {color: BG, fontFamily: 'Rubik-Medium'},
  rangeRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  dash: {color: MUTED},
  input: {
    flex: 1,
    height: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: BUTTON_BG,
    borderRadius: 12,
    backgroundColor: BG,
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: 'Rubik-Regular',
    textAlign: 'right',
  },
  addBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: GOLD,
    borderRadius: 12,
    justifyContent: 'center',
  },
  addBtnText: {color: GOLD, fontSize: 14, fontFamily: 'Rubik-Regular'},
  disabled: {opacity: 0.45},
  cityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    paddingStart: 12,
    paddingEnd: 6,
    borderRadius: 999,
    backgroundColor: GOLD,
  },
  cityChipText: {color: BG, fontSize: 14, fontFamily: 'Rubik-Medium'},
  cityChipX: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(30,29,39,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  save: {height: 50, borderRadius: 999, alignItems: 'center', justifyContent: 'center'},
  saveText: {color: BG, fontSize: 18, fontFamily: 'Rubik-Medium'},
  error: {color: '#FF7A7A', fontSize: 14, textAlign: 'left'},
  saved: {color: '#7FE0A6', fontSize: 14, textAlign: 'left'},
  summaryChip: {paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: BG},
  summaryChipText: {color: '#FFFFFF', fontSize: 14, fontFamily: 'Rubik-Regular'},
  summaryActions: {flexDirection: 'row', gap: 10},
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: GOLD,
    borderRadius: 999,
  },
  editBtnText: {color: GOLD, fontSize: 14, fontFamily: 'Rubik-Regular'},
  listHead: {flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 4, marginBottom: 12},
  listTitle: {color: '#FFFFFF', fontSize: 18, fontFamily: 'Rubik-Medium'},
  count: {
    minWidth: 26,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 13,
    backgroundColor: '#34F3E0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {color: BG, fontSize: 14, fontFamily: 'Rubik-Medium'},
  emptyBlock: {alignItems: 'center', gap: 8, marginTop: 40, paddingHorizontal: 20},
  emptyText: {color: 'rgba(255,255,255,0.75)', fontSize: 18, textAlign: 'center'},
  emptyHint: {color: 'rgba(255,255,255,0.5)', fontSize: 14, textAlign: 'center'},
  /** Cards: same as FavoritesScreen. */
  matchCard: {
    marginBottom: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    borderRadius: 16,
    backgroundColor: CARD_BG,
  },
  row: {flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 105},
  imageWrap: {width: 105, height: 105, borderRadius: 12, overflow: 'hidden'},
  thumb: {width: 105, height: 105, borderRadius: 12},
  thumbPlaceholder: {backgroundColor: '#1a1920', justifyContent: 'center', alignItems: 'center'},
  textCol: {flex: 1, justifyContent: 'center', alignItems: flexStart, gap: 5},
  title: {color: '#F7F3E6', fontSize: 18, lineHeight: 24, fontFamily: 'Rubik-Medium', textAlign: 'left', width: '100%'},
  facts: {color: GOLD, fontSize: 14, fontFamily: 'Rubik-Regular', textAlign: 'left', width: '100%'},
  addrRow: {flexDirection: 'row', alignItems: 'center', justifyContent: flexStart, gap: 4, width: '100%'},
  locationIcon: {width: 18, height: 18},
  address: {color: '#FFFFFF', fontSize: 14, lineHeight: 16, fontFamily: 'Rubik-Regular', textAlign: 'left', flexShrink: 1},
  ctaBtn: {
    alignSelf: 'stretch',
    height: 38,
    borderRadius: 1000,
    backgroundColor: BUTTON_BG,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  ctaText: {color: '#FFFFFF', fontSize: 18, fontFamily: 'Rubik-Medium'},
});
