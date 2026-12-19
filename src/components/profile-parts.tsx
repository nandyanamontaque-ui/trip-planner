import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { COUNTRIES, CONTINENTS, continentStats, countryName, countryOf, WORLD_COUNT, worldPct } from '@/lib/countries';
import { flagFor } from '@/lib/flags';
import { cleanUsername, okUsername, usernameFree, wishColorFor } from '@/lib/profile';
import { useColors, useScheme } from '@/lib/theme';

import { Field, T } from './ui';
import { Globe } from './globe';
import { WorldMap } from './world-map';

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** The map, the big numbers and the continent bars for a list of countries. */
export function TravelStats({ countries, shared, wish, color }: { countries: string[]; shared?: string[]; wish?: string[]; color?: string | null }) {
  const { t } = useTranslation();
  const c = useColors();
  const dark = useScheme() === 'dark';
  const conts = continentStats(countries);
  const reached = conts.filter((x) => x.n > 0).length;
  const [view, setView] = useState<'map' | 'globe'>('map');
  const [zoom, setZoom] = useState(1);
  const been = color ?? (dark ? c.sage : c.hero);
  const colors = { been, wish: wishColorFor(been), both: c.sun };
  const wishes = (wish ?? []).filter((k) => !countries.includes(k));
  // Start the globe facing the middle of where you've been (or want to go).
  const center = useMemo(() => {
    const pts = (countries.length ? countries : wishes).map((k) => countryOf(k)).filter((x): x is NonNullable<typeof x> => !!x);
    if (!pts.length) return undefined;
    const lon = Math.atan2(pts.reduce((s, p) => s + Math.sin((p.lon * Math.PI) / 180), 0), pts.reduce((s, p) => s + Math.cos((p.lon * Math.PI) / 180), 0)) * 180 / Math.PI;
    return [lon, pts.reduce((s, p) => s + p.lat, 0) / pts.length] as [number, number];
  }, [countries, wishes]);
  const label = t('profile.mapLabel', { count: countries.length });
  const max = view === 'map' ? 6 : 3;
  const ctl = (text: string, onPress: () => void, a11y: string, disabled?: boolean) => (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={a11y}
      style={{ minWidth: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, opacity: disabled ? 0.4 : 1 }}>
      <T variant="bold">{text}</T>
    </Pressable>
  );
  const dot = (col: string, text: string) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: col }} />
      <T variant="small" style={{ color: c.mute }}>{text}</T>
    </View>
  );
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {(['map', 'globe'] as const).map((k) => (
          <Pressable key={k} onPress={() => { setView(k); setZoom(1); }} accessibilityRole="radio" accessibilityState={{ checked: view === k }} aria-checked={view === k}
            style={{ borderRadius: 999, borderWidth: 1, borderColor: view === k ? c.hero : c.line, backgroundColor: view === k ? c.soft : 'transparent', paddingHorizontal: 14, paddingVertical: 6 }}>
            <T variant="label" style={{ color: view === k ? c.hero : c.mute }}>{t(`profile.view.${k}`)}</T>
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        {ctl('−', () => setZoom((z) => Math.max(1, z / 1.5)), t('profile.zoomOut'), zoom <= 1)}
        {ctl('+', () => setZoom((z) => Math.min(max, z * 1.5)), t('profile.zoomIn'), zoom >= max)}
      </View>
      {view === 'map'
        ? <WorldMap visited={countries} wish={wishes} both={shared} colors={colors} zoom={zoom} label={label} />
        : <Globe visited={countries} wish={wishes} both={shared} colors={colors} zoom={zoom} center={center} label={label} />}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {dot(colors.been, t('profile.legendBeen'))}
        {wishes.length > 0 && dot(colors.wish, t('profile.legendWish'))}
        {(shared?.length ?? 0) > 0 && dot(colors.both, t('profile.legendBoth'))}
        <T variant="small" style={{ color: c.mute }}>{view === 'globe' ? t('profile.dragGlobe') : zoom > 1 ? t('profile.dragMap') : ''}</T>
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {[[String(countries.length), t('profile.countries', { count: countries.length })], [`${worldPct(countries.length)}%`, t('profile.ofWorld', { n: WORLD_COUNT })], [`${reached}/7`, t('profile.continents')]].map(([big, small]) => (
          <View key={small} style={{ flex: 1, backgroundColor: c.soft, borderRadius: 14, padding: 12, gap: 2 }}>
            <T style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 30 }}>{big}</T>
            <T variant="small" style={{ color: c.mute }}>{small}</T>
          </View>
        ))}
      </View>
      <View style={{ gap: 8 }}>
        {conts.filter((x) => x.key !== 'an' || x.n > 0).map((x) => (
          <View key={x.key} style={{ gap: 3 }}>
            <View style={{ flexDirection: 'row' }}>
              <T variant="label" style={{ flex: 1 }}>{t(`profile.cont.${x.key}`)}</T>
              <T variant="label" style={{ color: c.mute }}>{x.n}/{x.total}</T>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: c.soft, overflow: 'hidden' }}>
              <View style={{ width: `${x.pct}%`, height: '100%', backgroundColor: c.sage }} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Flags in a wrap, for showing countries. */
export function FlagList({ codes, highlight }: { codes: string[]; highlight?: string[] }) {
  const { i18n } = useTranslation();
  const c = useColors();
  const hi = new Set(highlight ?? []);
  const sorted = [...codes].sort((a, b) => countryName(a, i18n.language).localeCompare(countryName(b, i18n.language)));
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {sorted.map((k) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: hi.has(k) ? c.sun : c.soft }}>
          <T>{flagFor(k)}</T>
          <T variant="label" style={{ fontSize: 12 }}>{countryName(k, i18n.language)}</T>
        </View>
      ))}
    </View>
  );
}

/** Search all countries and tap to add or remove. Suggestions (like countries from past trips) show first. */
export function CountryPicker({ value, onToggle, suggest = [], single }: { value: string[]; onToggle: (code: string) => void; suggest?: string[]; single?: boolean }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const f = fold(q.trim());
    if (!f) return [];
    return COUNTRIES.filter((x) => fold(x.en).includes(f) || fold(x.es).includes(f) || x.code === f).slice(0, 8);
  }, [q]);
  const chip = (code: string) => {
    const on = value.includes(code);
    return (
      <Pressable key={code} onPress={() => { onToggle(code); if (single) setQ(''); }} accessibilityRole={single ? 'radio' : 'checkbox'} accessibilityState={{ checked: on }} aria-checked={on}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 16, borderWidth: 1, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.hero : c.card, paddingHorizontal: 10, minHeight: 34 }}>
        <T>{flagFor(code)}</T>
        <T variant="label" style={{ color: on ? c.heroInk : c.ink, fontSize: 13 }}>{on && !single ? '✓ ' : ''}{countryName(code, i18n.language)}</T>
      </Pressable>
    );
  };
  const extra = suggest.filter((k) => !value.includes(k));
  return (
    <View style={{ gap: 8 }}>
      <Field value={q} onChangeText={setQ} placeholder={t('profile.searchCountry')} accessibilityLabel={t('profile.searchCountry')} />
      {list.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{list.map((x) => chip(x.code))}</View>}
      {extra.length > 0 && !q && <>
        <T variant="label" style={{ color: c.mute }}>{t('profile.fromTrips')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{extra.map(chip)}</View>
      </>}
      {!single && value.length > 0 && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{[...value].sort((a, b) => countryName(a, i18n.language).localeCompare(countryName(b, i18n.language))).map(chip)}</View>}
    </View>
  );
}

/** A username box that checks, as you type, whether the name is free. */
export function UsernameField({ value, onChange, mine, onStatus }: { value: string; onChange: (v: string) => void; mine: string | null; onStatus?: (ok: boolean) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const [state, setState] = useState<'idle' | 'checking' | 'free' | 'taken' | 'bad'>('idle');
  useEffect(() => {
    let live = true;
    const v = value;
    const tm = setTimeout(async () => {
      let next: typeof state;
      if (!v || v === mine) next = 'idle';
      else if (!okUsername(v)) next = 'bad';
      else { if (live) setState('checking'); const free = await usernameFree(v); next = free === false ? 'taken' : 'free'; }
      if (!live) return;
      setState(next);
      onStatus?.(next === 'idle' || next === 'free');
    }, 400);
    return () => { live = false; clearTimeout(tm); };
  }, [value, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  const note = state === 'bad' ? t('profile.userBad') : state === 'taken' ? t('profile.userTaken') : state === 'free' ? t('profile.userFree') : state === 'checking' ? '…' : t('profile.userHelp');
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <T variant="bold" style={{ color: c.mute }}>@</T>
        <Field value={value} onChangeText={(v) => onChange(cleanUsername(v))} placeholder={t('profile.userPh')} accessibilityLabel={t('profile.username')}
          autoCapitalize="none" autoCorrect={false} maxLength={20} style={{ flex: 1, minWidth: 0, width: 10 }} />
      </View>
      <T variant="small" style={{ color: state === 'bad' || state === 'taken' ? c.danger : state === 'free' ? c.sage : c.mute }}>{note}</T>
    </View>
  );
}

export { CONTINENTS };
