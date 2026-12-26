import React, {useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  PanResponder,
  Platform,
  I18nManager,
} from 'react-native';
import {NoBackSwipeZone} from './NoBackSwipeZone';
import {getRangeSliderPercentFromEvent} from '../utils/rtlLayout';
import {AREA_FILTER_CAP} from '../utils/areaFilter';

const STEP = 5;
const THUMB_SIZE = 22;
const IS_WEB = Platform.OS === 'web';
/** Minimum sits on the right, like PriceFilterScreen. Touch X is always physical LTR. */
const IS_RTL_VISUAL = IS_WEB || I18nManager.isRTL;

const clampArea = n => Math.max(0, Math.min(AREA_FILTER_CAP, n));
const toPercent = v => (clampArea(v) / AREA_FILTER_CAP) * 100;

/** Native swaps left/right under forced RTL; web does not, so it needs `right`. */
const thumbStyle = percent =>
  IS_WEB
    ? {right: `${percent}%`, marginRight: -THUMB_SIZE / 2}
    : {left: `${percent}%`, marginLeft: -THUMB_SIZE / 2};
const fillStyle = (from, to) =>
  IS_WEB
    ? {right: `${from}%`, width: `${Math.max(0, to - from)}%`}
    : {left: `${from}%`, width: `${Math.max(0, to - from)}%`};

function AreaInput({label, value, emptyValue, onChange, onDone}) {
  const [draft, setDraft] = useState(null);
  return (
    <View style={styles.pill}>
      <TextInput
        accessibilityLabel={label}
        value={draft ?? String(value)}
        onFocus={() => setDraft(String(value))}
        onChangeText={text => {
          const digits = text.replace(/[^\d]/g, '').slice(0, 4);
          setDraft(digits);
          onChange(digits ? clampArea(Number(digits)) : emptyValue);
        }}
        onBlur={() => {
          setDraft(null);
          onDone();
        }}
        keyboardType="numeric"
        inputMode="numeric"
        style={styles.pillInput}
        textAlign="center"
        selectTextOnFocus
        returnKeyType="done"
      />
      {draft == null && value >= AREA_FILTER_CAP && (
        <Text style={styles.pillText}>+</Text>
      )}
      <Text style={styles.pillText}>מ"ר</Text>
    </View>
  );
}

/** Property size, 0 to 500+ m²: two typed values and a two-thumb slider. */
export default function AreaRangeFilter({label, min, max, onChange}) {
  const sliderRef = useRef(null);
  const activeThumb = useRef(null);
  const latest = useRef({});
  latest.current = {min, max, onChange};

  const panResponder = useMemo(() => {
    const drag = percent => {
      const {min: lo, max: hi, onChange: emit} = latest.current;
      const value = clampArea(
        Math.round(((percent / 100) * AREA_FILTER_CAP) / STEP) * STEP,
      );
      if (activeThumb.current === 'min') emit(Math.min(value, hi), hi);
      else emit(lo, Math.max(value, lo));
    };
    const pickThumb = percent => {
      const lo = toPercent(latest.current.min);
      const hi = toPercent(latest.current.max);
      const toLo = Math.abs(percent - lo);
      const toHi = Math.abs(percent - hi);
      // Thumbs on the same spot: take the one that can move towards the finger.
      if (toLo === toHi) return percent < lo || lo >= 100 ? 'min' : 'max';
      return toLo < toHi ? 'min' : 'max';
    };
    const withPercent = (nativeEvent, run) => {
      // The screen scrolls, so the track is measured on every touch.
      sliderRef.current?.measureInWindow((x, _y, width) => {
        if (!(width > 0)) return;
        const raw = getRangeSliderPercentFromEvent(
          nativeEvent,
          width,
          x,
          sliderRef,
        );
        run(IS_RTL_VISUAL ? 100 - raw : raw);
      });
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: evt =>
        withPercent(evt.nativeEvent, percent => {
          activeThumb.current = pickThumb(percent);
          drag(percent);
        }),
      onPanResponderMove: evt =>
        withPercent(evt.nativeEvent, percent => {
          if (activeThumb.current) drag(percent);
        }),
      onPanResponderRelease: () => {
        activeThumb.current = null;
      },
    });
  }, []);

  const sortBounds = () => {
    if (min > max) onChange(max, min);
  };
  const minPercent = toPercent(Math.min(min, max));
  const maxPercent = toPercent(Math.max(min, max));

  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputsRow}>
        <AreaInput
          label="שטח מינימום"
          value={min}
          emptyValue={0}
          onChange={next => onChange(next, max)}
          onDone={sortBounds}
        />
        <Text style={styles.dash}>-</Text>
        <AreaInput
          label="שטח מקסימום"
          value={max}
          emptyValue={AREA_FILTER_CAP}
          onChange={next => onChange(min, next)}
          onDone={sortBounds}
        />
      </View>
      <View style={styles.sliderInset}>
        <View
          ref={sliderRef}
          style={styles.slider}
          collapsable={false}
          {...panResponder.panHandlers}>
          <NoBackSwipeZone />
          <View style={styles.track}>
            <View style={[styles.trackFill, fillStyle(minPercent, maxPercent)]} />
          </View>
          <View
            style={[styles.thumb, thumbStyle(minPercent)]}
            pointerEvents="none"
          />
          <View
            style={[styles.thumb, thumbStyle(maxPercent)]}
            pointerEvents="none"
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    color: '#fff',
    fontSize: 18,
    marginBottom: 14,
    fontFamily: 'Rubik-Regular',
    textAlign: 'left',
  },
  inputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  pill: {
    flex: 1,
    minWidth: 0,
    height: 52,
    borderRadius: 1000,
    borderWidth: 1,
    borderColor: '#8C85B3',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 16,
  },
  pillInput: {
    minWidth: 44,
    color: '#fff',
    fontSize: 18,
    fontFamily: 'Rubik-Medium',
    paddingVertical: 0,
    paddingHorizontal: 0,
    ...(IS_WEB ? {width: 44, outlineStyle: 'none'} : {}),
  },
  pillText: {color: '#fff', fontSize: 18, fontFamily: 'Rubik-Medium'},
  dash: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 18,
    fontFamily: 'Rubik-Regular',
  },
  sliderInset: {paddingHorizontal: THUMB_SIZE / 2},
  slider: {width: '100%', height: 42, justifyContent: 'center'},
  track: {
    width: '100%',
    height: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 1000,
  },
  trackFill: {
    position: 'absolute',
    top: 0,
    height: 4,
    borderRadius: 1000,
    backgroundColor: '#FFCF4B',
  },
  thumb: {
    position: 'absolute',
    top: 10,
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: '#FFCF4B',
    borderWidth: 1,
    borderColor: '#F3C13D',
  },
});
