import React from 'react';

/**
 * RN 0.81 + React 19: Text and TextInput are plain function components and
 * Pressable is a memo of one. React 19 ignores defaultProps on function
 * components and they have no forwardRef `.render` to wrap, so the app-wide
 * text settings (no iOS font scaling, in-app font size / contrast / links)
 * silently stopped applying after the Expo 54 upgrade.
 *
 * Each component's own module exports a read-only getter, but the
 * `react-native` entry object uses plain (configurable) getters, and every
 * screen reads `Text` from it at render time. So this redefines those
 * getters to return a thin wrapper that decorates the props first. `ref` is a
 * normal prop in React 19, so it passes through untouched.
 */
const SKIP_STATIC_KEYS = new Set([
  '$$typeof',
  'type',
  'compare',
  'render',
  'displayName',
  'name',
  'length',
  'prototype',
]);

function wrapComponent(Original, decorate) {
  function PiA11yWrapped(props) {
    return React.createElement(Original, decorate(props));
  }
  if (typeof Original === 'function') {
    // Statics such as TextInput.State.
    Object.keys(Original).forEach(key => {
      if (SKIP_STATIC_KEYS.has(key)) return;
      try {
        PiA11yWrapped[key] = Original[key];
      } catch (_) {}
    });
  }
  PiA11yWrapped.displayName =
    Original.displayName ||
    Original.name ||
    (Original.type && (Original.type.displayName || Original.type.name)) ||
    'PiA11yWrapped';
  PiA11yWrapped.__piA11yPatched = true;
  return PiA11yWrapped;
}

function patchExport(RN, name, decorate) {
  try {
    const Original = RN[name];
    if (!Original || Original.__piA11yPatched) return false;
    // forwardRef components are patched in place through `.render`.
    if (typeof Original.render === 'function') return false;
    const desc = Object.getOwnPropertyDescriptor(RN, name);
    if (desc && desc.configurable === false) return false;
    const Wrapped = wrapComponent(Original, decorate);
    Object.defineProperty(RN, name, {
      configurable: true,
      enumerable: true,
      get: () => Wrapped,
    });
    return RN[name] === Wrapped;
  } catch (_) {
    return false;
  }
}

export function patchNativeFunctionComponents({text, input, link}) {
  const RN = require('react-native');
  patchExport(RN, 'Text', text);
  patchExport(RN, 'TextInput', input);
  patchExport(RN, 'Pressable', link);
}
