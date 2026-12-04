import React, {useState} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  Pressable,
  TextInput,
  useWindowDimensions,
  I18nManager,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import FilterSaveButton from '../components/FilterSaveButton';
import FilterScreenBackBar from '../components/FilterScreenBackBar';
import AmenityQuantityPill from '../components/AmenityQuantityPill';
import {flexStart, forceLtrStyle, getSheetBottomInset} from '../utils/rtlLayout';

const BG = '#2B2A39';
const DIVIDER = '#373548';
const INPUT_BORDER = '#8C85B3';

const MENU_ICON = require('../assets/buttom-bar/rooms_number.png');
const FILTER_CHECK = require('../assets/filter-check.png');

/** Rooms stepper: half-room jumps, then "6+" for six or more. */
const ROOM_STEPS = [1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, '6+'];

const formatRoomStep = value => {
  if (value === '6+') return '6+';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  const half = Math.round(n * 2) / 2;
  return String(half);
};

const nearestRoomStep = raw => {
  const text = String(raw ?? '').trim().replace(',', '.');
  if (text === '6+' || text === '6 +') return '6+';
  const n = Number(text);
  if (!Number.isFinite(n)) return null;
  if (n > 6) return '6+';
  const half = Math.round(Math.max(1, n) * 2) / 2;
  return half > 6 ? '6+' : half < 1 ? 1 : half;
};

const roomStepIndex = value => {
  const exact = ROOM_STEPS.indexOf(value);
  if (exact >= 0) return exact;
  const snapped = nearestRoomStep(value);
  const idx = ROOM_STEPS.indexOf(snapped);
  return idx < 0 ? 0 : idx;
};

const shiftRoomStep = (value, dir) =>
  ROOM_STEPS[Math.max(0, Math.min(ROOM_STEPS.length - 1, roomStepIndex(value) + dir))];

function StepperRow({
  label,
  value,
  suffix = '',
  onMinus,
  onPlus,
  onCommitValue,
  halfRooms = false,
}) {
  const shown = halfRooms ? formatRoomStep(ROOM_STEPS[roomStepIndex(value)]) : String(value ?? '');
  const shownRef = React.useRef(shown);
  shownRef.current = shown;
  const inputRef = React.useRef(null);
  const skipCommit = React.useRef(false);
  const skipTimer = React.useRef(0);
  const [draft, setDraft] = useState(null);
  const display = draft == null ? shown : draft;

  const commitText = text => {
    if (halfRooms) {
      const next = nearestRoomStep(text);
      if (next == null) setDraft(null);
      else onCommitValue(next);
      return;
    }
    const normalized = String(text ?? '').replace(/[^\d]/g, '');
    if (!normalized) {
      setDraft(null);
      return;
    }
    const parsed = Number.parseInt(normalized, 10);
    if (!Number.isFinite(parsed)) setDraft(null);
    else onCommitValue(parsed);
  };

  const step = handler => {
    skipCommit.current = true;
    if (draft != null) commitText(draft);
    setDraft(null);
    handler();
    clearTimeout(skipTimer.current);
    skipTimer.current = setTimeout(() => {
      skipCommit.current = false;
      inputRef.current?.setNativeProps?.({text: shownRef.current});
    }, 120);
  };

  return (
    <View style={styles.sectionWrap}>
      <Text style={styles.inputLabel}>{label}</Text>
      <View style={styles.counterInput}>
        <TouchableOpacity style={styles.counterButtonLeft} onPress={() => step(onPlus)}>
          <Text style={styles.counterButton}>+</Text>
        </TouchableOpacity>
        <View style={styles.counterDivider} />
        <View style={styles.counterValueContainer}>
          <TextInput
            ref={inputRef}
            value={display}
            onChangeText={text => {
              if (skipCommit.current) {
                inputRef.current?.setNativeProps?.({text: shownRef.current});
                return;
              }
              setDraft(text);
            }}
            onBlur={() => {
              if (skipCommit.current) {
                setDraft(null);
                return;
              }
              if (draft == null) return;
              commitText(draft);
              setDraft(null);
            }}
            onSubmitEditing={() => {
              if (draft == null) return;
              commitText(draft);
              setDraft(null);
            }}
            keyboardType={halfRooms ? 'decimal-pad' : 'numeric'}
            returnKeyType="done"
            style={styles.counterValueInput}
            textAlign="center"
          />
          {!!suffix && <Text style={styles.counterValueSuffix}>{suffix}</Text>}
        </View>
        <View style={styles.counterDivider} />
        <TouchableOpacity style={styles.counterButtonRight} onPress={() => step(onMinus)}>
          <Text style={styles.counterButton}>−</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.divider} />
    </View>
  );
}

const RoomsFilterScreen = ({
  initialFilter,
  onClose,
  onSave,
  selectedCategory,
}) => {
  const insets = useSafeAreaInsets();
  const {height: screenHeight} = useWindowDimensions();
  const compact = screenHeight < 760;
  const isBnb = selectedCategory === 5 || selectedCategory === '5';

  const [area, setArea] = useState(initialFilter?.area ?? 60);
  const [rooms, setRooms] = useState(() => {
    const initial = initialFilter?.rooms ?? 2;
    return ROOM_STEPS.includes(initial) ? initial : nearestRoomStep(initial) ?? 2;
  });
  const [floor, setFloor] = useState(initialFilter?.floor ?? 2);
  const [parkingEnabled, setParkingEnabled] = useState(
    initialFilter != null && initialFilter.parking != null,
  );
  const [parkingValue, setParkingValue] = useState(initialFilter?.parking ?? 1);
  const [balconyEnabled, setBalconyEnabled] = useState(
    initialFilter != null && initialFilter.balcony != null,
  );
  const [balconyValue, setBalconyValue] = useState(initialFilter?.balcony ?? 1);
  const [elevator, setElevator] = useState(initialFilter?.elevator ?? false);
  const [mamad, setMamad] = useState(initialFilter?.mamad ?? false);
  const [freeParking, setFreeParking] = useState(
    initialFilter?.freeParking ?? false,
  );
  const bottomInset = getSheetBottomInset(insets);

  const handleSave = () => {
    if (onSave) {
      if (isBnb) {
        onSave({
          rooms,
          area: null, // BnB UI has no area input in the design
          floor,
          parking: parkingEnabled ? parkingValue : null,
          balcony: null,
          elevator: elevator || null,
          mamad: mamad || null,
          freeParking: freeParking || null,
        });
      } else {
        onSave({
          area,
          rooms,
          floor,
          parking: parkingEnabled ? parkingValue : null,
          balcony: balconyEnabled ? balconyValue : null,
          elevator: elevator || null,
          mamad: mamad || null,
          freeParking: null,
        });
      }
    }
    onClose?.();
  };

  const handleClear = () => {
    if (onSave) onSave(null);
    onClose?.();
  };

  const CheckRow = ({label, checked, onToggle}) => (
    <TouchableOpacity
      style={styles.amenityOption}
      onPress={onToggle}
      activeOpacity={0.8}>
      <View style={styles.checkboxWrap}>
        {checked ? (
          <Image
            source={FILTER_CHECK}
            style={styles.filterCheckImage}
            resizeMode="contain"
            accessibilityLabel="מסומן"
          />
        ) : (
          <View style={styles.checkboxCircle} />
        )}
      </View>
      <Text style={styles.amenityText}>{label}</Text>
    </TouchableOpacity>
  );

  const OptionPills = ({selected, onSelect}) => (
    <View style={styles.amenityQuantitySelector}>
      {[4, 3, 2, 1].map(qty => (
        <AmenityQuantityPill
          key={qty}
          qty={qty}
          selected={selected === qty}
          onPress={() => onSelect(qty)}
          style={styles.amenityQuantityButtonContainer}
        />
      ))}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={{height: insets.top}} />
      <FilterScreenBackBar onClose={onClose} />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: compact ? 16 : 24,
            paddingBottom: compact ? 16 : 24,
          },
        ]}
        scrollEnabled
        showsVerticalScrollIndicator={false}>
        <View style={[styles.header, compact && styles.headerCompact]}>
          <Image
            source={MENU_ICON}
            style={styles.headerIcon}
            resizeMode="contain"
          />
          <Text style={styles.title}>חדרים</Text>
        </View>

        {!isBnb && (
          <StepperRow
            label="שטח הנכס"
            value={area}
            suffix='מ"ר'
            onMinus={() => setArea(v => Math.max(1, Number(v) - 1))}
            onPlus={() => setArea(v => Number(v) + 1)}
            onCommitValue={next => setArea(Math.max(1, next))}
          />
        )}
        <StepperRow
          label="מספר חדרים"
          value={rooms}
          halfRooms
          onMinus={() => setRooms(current => shiftRoomStep(current, -1))}
          onPlus={() => setRooms(current => shiftRoomStep(current, 1))}
          onCommitValue={setRooms}
        />
        <StepperRow
          label="קומה"
          value={floor}
          onMinus={() => setFloor(v => Math.max(0, Number(v) - 1))}
          onPlus={() => setFloor(v => Number(v) + 1)}
          onCommitValue={next => setFloor(Math.max(0, next))}
        />

        <CheckRow
          label={isBnb ? 'כמות חנייה' : 'חנייה'}
          checked={parkingEnabled}
          onToggle={() => setParkingEnabled(!parkingEnabled)}
        />
        {parkingEnabled && (
          <OptionPills selected={parkingValue} onSelect={setParkingValue} />
        )}
        <View style={styles.divider} />

        {!isBnb && (
          <>
            <CheckRow
              label="מרפסת"
              checked={balconyEnabled}
              onToggle={() => setBalconyEnabled(!balconyEnabled)}
            />
            {balconyEnabled && (
              <OptionPills selected={balconyValue} onSelect={setBalconyValue} />
            )}
            <View style={styles.divider} />
          </>
        )}

        {isBnb && (
          <>
            <CheckRow
              label="חנייה בחינם"
              checked={freeParking}
              onToggle={() => setFreeParking(!freeParking)}
            />
            <View style={styles.divider} />
          </>
        )}
        <CheckRow
          label="מעלית"
          checked={elevator}
          onToggle={() => setElevator(!elevator)}
        />
        <View style={styles.divider} />

        <CheckRow
          label='ממ"ד'
          checked={mamad}
          onToggle={() => setMamad(!mamad)}
        />
        <View style={styles.divider} />
      </ScrollView>

      <View
        style={[
          styles.footer,
          compact && styles.footerCompact,
          {paddingBottom: bottomInset + 8},
        ]}>
        <FilterSaveButton onPress={handleSave} style={styles.saveBtnWrap} />
        <TouchableOpacity style={styles.clearWrap} onPress={handleClear}>
          <Text style={styles.clearText}>נקה</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    overflow: 'hidden',
  },
  scroll: {flex: 1},
  scrollContent: {paddingHorizontal: 24, paddingTop: 24},
  header: {alignItems: 'center', marginBottom: 24},
  headerCompact: {marginBottom: 16},
  headerIcon: {width: 24, height: 24},
  title: {
    color: '#fff',
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.54,
    fontFamily: 'Rubik-Regular',
    marginTop: 10,
  },
  sectionWrap: {marginBottom: 8},
  inputLabel: {
    color: '#fff',
    fontSize: 18,
    marginBottom: 14,
    fontFamily: 'Rubik-Regular',
    textAlign: 'left',
  },
  counterInput: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    borderRadius: 1000,
    borderWidth: 1,
    borderColor: INPUT_BORDER,
    overflow: 'hidden',
    ...forceLtrStyle,
  },
  counterButtonLeft: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  counterButtonRight: {
    flex: 1,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  counterButton: {
    color: '#fff',
    fontSize: 30,
    fontFamily: 'Rubik-Regular',
    lineHeight: 30,
  },
  counterDivider: {width: 1, height: '100%', backgroundColor: '#343243'},
  counterValueContainer: {
    flex: 2,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  counterValueInput: {
    color: '#fff',
    fontSize: 18,
    fontFamily: 'Rubik-Medium',
    minWidth: 48,
    paddingVertical: 0,
    paddingHorizontal: 0,
    textAlign: 'center',
  },
  counterValueSuffix: {
    color: '#fff',
    fontSize: 18,
    fontFamily: 'Rubik-Medium',
  },
  divider: {
    height: 1,
    backgroundColor: DIVIDER,
    marginTop: 20,
  },
  amenityOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: flexStart,
    paddingVertical: 10,
  },
  amenityText: {color: '#fff', fontSize: 18, fontFamily: 'Rubik-Regular'},
  checkboxWrap: {
    width: 24,
    height: 24,
    marginRight: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: '#A5A5A5',
    backgroundColor: '#27262F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Full control: golden ring + check from `filter-check.png` (checked state only). */
  filterCheckImage: {
    width: 22,
    height: 22,
  },
  amenityQuantitySelector: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 16,
    justifyContent: flexStart,
  },
  amenityQuantityButtonContainer: {marginLeft: 8},
  amenityQuantityButton: {
    borderWidth: 1.5,
    borderColor: '#4D4966',
    borderRadius: 846.154,
    width: 56,
    height: 40,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: flexStart,
  },
  amenityQuantityButtonSelected: {
    borderRadius: 846.154,
    width: 56,
    height: 40,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: flexStart,
  },
  amenityQuantityText: {
    color: '#fff',
    fontSize: 18,
    fontFamily: 'Rubik-Medium',
  },
  amenityQuantityTextSelected: {
    color: '#1E1D27',
    fontSize: 18,
    fontFamily: 'Rubik-Medium',
  },
  amenityQuantityDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: '#4D4966',
    marginLeft: 6,
  },
  amenityQuantityDotSelected: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#27262F',
    marginLeft: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amenityQuantityDotInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 12,
    alignItems: 'center',
    backgroundColor: BG,
    borderTopWidth: 1,
    borderTopColor: DIVIDER,
  },
  footerCompact: {paddingTop: 8},
  saveBtnWrap: {marginBottom: 12, width: '100%'},
  clearWrap: {alignItems: 'center'},
  clearText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontFamily: 'Rubik-Regular',
    textDecorationLine: 'underline',
  },
});

export default RoomsFilterScreen;
