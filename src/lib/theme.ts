import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { palette } from '@/constants/theme';

/** Light, dark, or follow the phone/computer setting. Saved on this device. */
export type ThemePref = 'system' | 'light' | 'dark';

const KEY = 'sendera.theme';
let pref: ThemePref = 'system';
const subs = new Set<() => void>();

// The web reads it right away so the first paint is already in the right mode.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  const v = window.localStorage.getItem(KEY);
  if (v === 'light' || v === 'dark') pref = v;
} else {
  AsyncStorage.getItem(KEY).then((v) => { if (v === 'light' || v === 'dark') { pref = v; subs.forEach((f) => f()); } }).catch(() => {});
}

export function setThemePref(p: ThemePref) {
  pref = p;
  AsyncStorage.setItem(KEY, p).catch(() => {});
  subs.forEach((f) => f());
}

export function useThemePref() {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => pref, () => pref);
}

/** The mode actually showing: the saved choice, or the device setting. */
export function useScheme(): 'light' | 'dark' {
  const sys = useColorScheme();
  const p = useThemePref();
  return p === 'system' ? (sys === 'dark' ? 'dark' : 'light') : p;
}

export function useColors() {
  return palette[useScheme()];
}
