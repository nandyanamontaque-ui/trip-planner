import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { searchCities, searchPlaces } from '@/lib/geo';
import { stars } from '@/lib/gmaps';
import { useColors } from '@/lib/theme';
import type { GeoResult } from '@/lib/types';

import { Btn, Field, T } from './ui';

/** Type to search places (Google, or OpenStreetMap as a fallback); pick a result, or add exactly what you typed. */
export function PlaceSearch({ placeholder, onPick, near, buttonLabel, cities }: {
  placeholder: string; onPick: (g: GeoResult | { name: string }) => void;
  near?: { lat: number; lon: number } | null; buttonLabel: string;
  /** Searching for a trip stop: towns and cities first. */
  cities?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [q, setQ] = useState('');
  const [res, setRes] = useState<GeoResult[] | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const term = q.trim();
    if (term.length < 3) { setRes(null); return; }
    timer.current = setTimeout(async () => {
      const my = ++seq.current;
      setBusy(true);
      try {
        const r = cities ? await searchCities(term, i18n.language) : await searchPlaces(term, i18n.language, near);
        if (my === seq.current) setRes(r);
      } catch {
        if (my === seq.current) setRes([]);
      } finally {
        if (my === seq.current) setBusy(false);
      }
    }, 650);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [q, i18n.language, near?.lat, near?.lon, cities]);

  const pick = (g: GeoResult | { name: string }) => { onPick(g); setQ(''); setRes(null); };

  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Field value={q} onChangeText={setQ} placeholder={placeholder} accessibilityLabel={placeholder} style={{ flex: 1, flexShrink: 1, minWidth: 0, width: 10 }}
          onSubmitEditing={() => q.trim() && pick(res?.[0] ?? { name: q.trim() })} />
        <Btn kind="ghost" title={buttonLabel} disabled={!q.trim()} onPress={() => pick(res?.[0] ?? { name: q.trim() })} />
      </View>
      {busy && <T variant="small" style={{ color: c.mute }}>{t('route.searching')}</T>}
      {res && !busy && (
        <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 12, backgroundColor: c.card, overflow: 'hidden' }}>
          {res.length === 0 && <T variant="small" style={{ color: c.mute, padding: 10 }}>{t('route.noResults')}</T>}
          {res.map((r, i) => (
            <Pressable key={i} onPress={() => pick(r)} accessibilityRole="button"
              style={({ pressed }) => ({ padding: 10, borderBottomWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.soft : 'transparent' })}>
              <T variant="bold">{r.name}</T>
              {(r.kind || r.rating != null) && <T variant="small" style={{ color: c.ink }}>{[r.kind, stars(r.rating ?? null, r.rating_count ?? null, i18n.language)].filter(Boolean).join(' · ')}</T>}
              <T variant="small" style={{ color: c.mute }} numberOfLines={1}>{r.label}</T>
            </Pressable>
          ))}
          <Pressable onPress={() => pick({ name: q.trim() })} accessibilityRole="button" style={{ padding: 10 }}>
            <T variant="label" style={{ color: c.mute }}>{t('route.addTyped', { q: q.trim() })}</T>
          </Pressable>
        </View>
      )}
    </View>
  );
}
