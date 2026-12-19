import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { COUNTRIES, CONTINENTS, continentStats, countryName, WORLD_COUNT, worldPct } from '@/lib/countries';
import { flagFor } from '@/lib/flags';
import { cleanUsername, okUsername, usernameFree } from '@/lib/profile';
import { useColors } from '@/lib/theme';

import { Field, T } from './ui';
import { WorldMap } from './world-map';

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** The map, the big numbers and the continent bars for a list of countries. */
export function TravelStats({ countries, shared }: { countries: string[]; shared?: string[] }) {
  const { t } = useTranslation();
  const c = useColors();
  const conts = continentStats(countries);
  const reached = conts.filter((x) => x.n > 0).length;
  return (
    <View style={{ gap: 14 }}>
      <WorldMap visited={countries} both={shared} label={t('profile.mapLabel', { count: countries.length })} />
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
