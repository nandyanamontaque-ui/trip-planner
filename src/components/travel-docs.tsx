import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { addDays, fmtDate, isValidDay, parseDay, toDay, today } from '@/lib/dates';
import { loadProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';
import type { TripData } from '@/lib/trip-data';
import { useColors } from '@/lib/theme';

import { DateField } from './date-field';
import { Btn, Card, Field, T } from './ui';

export type DocKind = 'passport' | 'visa' | 'license' | 'insurance' | 'other';
const KINDS: DocKind[] = ['passport', 'visa', 'license', 'insurance', 'other'];
const ICON: Record<DocKind, string> = { passport: '🛂', visa: '📄', license: '🚗', insurance: '🩺', other: '📎' };
export type TravelDoc = { id: string; kind: DocKind; label: string | null; expires_on: string | null };

function useDocs() {
  const [docs, setDocs] = useState<TravelDoc[] | null>(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from('travel_docs').select('id,kind,label,expires_on').order('created_at');
    setDocs((data ?? []) as TravelDoc[]);
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  return { docs, load };
}

/** Settings: your own travel documents. Only you can see them, and we only keep the type and the expiry date. */
export function DocsManager() {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const { docs, load } = useDocs();
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<DocKind>('passport');
  const [label, setLabel] = useState('');
  const [exp, setExp] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    if (exp && !isValidDay(exp)) return setErr(t('docs.badDate'));
    await supabase.from('travel_docs').insert({ kind, label: label.trim() || null, expires_on: exp || null });
    setAdding(false); setLabel(''); setExp(''); setErr(null);
    load();
  };
  const remove = async (id: string) => { await supabase.from('travel_docs').delete().eq('id', id); load(); };

  return (
    <View style={{ gap: 8 }}>
      {(docs ?? []).map((x) => {
        const soon = x.expires_on && x.expires_on < toDay(addDays(parseDay(today()), 183));
        return (
          <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.soft, borderRadius: 12, padding: 12 }}>
            <T>{ICON[x.kind]}</T>
            <View style={{ flex: 1 }}>
              <T variant="bold">{x.label || t(`docs.kind.${x.kind}`)}</T>
              <T variant="small" style={{ color: soon ? c.danger : c.mute }}>
                {x.expires_on ? t('docs.expires', { date: fmtDate(parseDay(x.expires_on), i18n.language, { year: 'numeric', month: 'short', day: 'numeric' }) }) : t('docs.noExpiry')}
              </T>
            </View>
            <Pressable onPress={() => remove(x.id)} accessibilityRole="button" accessibilityLabel={t('common.delete')} hitSlop={8}>
              <T variant="bold" style={{ color: c.mute }}>✕</T>
            </Pressable>
          </View>
        );
      })}
      {adding ? (
        <Card style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {KINDS.map((k) => {
              const on = k === kind;
              return (
                <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}
                  style={{ borderWidth: 1, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.hero : c.card, borderRadius: 20, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' }}>
                  <T variant="label" style={{ color: on ? c.heroInk : c.ink }}>{ICON[k]} {t(`docs.kind.${k}`)}</T>
                </Pressable>
              );
            })}
          </View>
          <Field value={label} onChangeText={setLabel} placeholder={t(`docs.ph.${kind}`)} accessibilityLabel={t('docs.label')} maxLength={80} />
          <T variant="label" style={{ color: c.mute }}>{t('docs.expiry')}</T>
          {/* Tap for a calendar, or type the date. */}
          <DateField value={exp} label={t('docs.expiry')} onChange={(v) => { setExp(v); setErr(null); }} />
          {err && <T variant="small" style={{ color: c.danger }}>{err}</T>}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn small title={t('common.save')} onPress={save} />
            <Btn small kind="ghost" title={t('common.cancel')} onPress={() => setAdding(false)} />
          </View>
        </Card>
      ) : (
        <Btn kind="ghost" small title={`+ ${t('docs.add')}`} onPress={() => setAdding(true)} style={{ alignSelf: 'flex-start' }} />
      )}
      <T variant="small" style={{ color: c.mute }}>🔒 {t('docs.private')}</T>
    </View>
  );
}

/** The day a trip ends: its end date, or the start plus every night planned. */
function tripEnd(d: TripData) {
  if (d.trip.end_date) return d.trip.end_date;
  return toDay(addDays(parseDay(d.trip.start_date), d.legs.reduce((s, l) => s + l.nights, 0)));
}

/** On a trip: warns you if your passport (or another document) runs out too close to the trip. Many countries want 6 months left. */
const US_ZONE = new Set(['us', 'pr', 'vi', 'gu', 'as', 'mp']);

export function DocsWarning({ d }: { d: TripData }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const { docs } = useDocs();
  const [home, setHome] = useState<string | null | undefined>(undefined);
  useEffect(() => { if (d.me) loadProfile(d.me).then((p) => setHome(p?.profile?.home_country ?? null)).catch(() => setHome(null)); }, [d.me]);
  if (!docs) return null;
  const end = tripEnd(d);
  const sixAfter = toDay(addDays(parseDay(end), 183));
  // US travelers don't need a passport for Puerto Rico and the other US territories.
  const zone = (code: string | null | undefined) => (code && US_ZONE.has(code.toLowerCase()) ? 'us' : code?.toLowerCase() ?? null);
  const abroad = d.legs.length > 0 && (!home || d.legs.some((l) => !l.country_code || zone(l.country_code) !== zone(home)));
  const passports = docs.filter((x) => x.kind === 'passport');
  const fmt = (s: string) => fmtDate(parseDay(s), i18n.language, { year: 'numeric', month: 'short', day: 'numeric' });

  const problems = docs.filter((x) => x.expires_on && x.expires_on < sixAfter).map((x) => {
    const name = x.label || t(`docs.kind.${x.kind}`);
    if (x.expires_on! < d.trip.start_date) return t('docs.expiredBefore', { name, date: fmt(x.expires_on!) });
    if (x.expires_on! <= end) return t('docs.expiresDuring', { name, date: fmt(x.expires_on!) });
    return x.kind === 'passport' && abroad ? t('docs.sixMonths', { name, date: fmt(x.expires_on!) }) : null;
  }).filter(Boolean) as string[];

  if (problems.length) {
    return (
      <Card style={{ gap: 6, borderLeftWidth: 6, borderLeftColor: c.danger }}>
        {problems.map((p) => <T key={p}>⚠️ {p}</T>)}
        <Pressable onPress={() => router.push('/settings')} accessibilityRole="link"><T variant="label" style={{ color: c.hero, textDecorationLine: 'underline' }}>{t('docs.manage')}</T></Pressable>
      </Card>
    );
  }
  if (abroad && !passports.length) {
    return (
      <Pressable onPress={() => router.push('/settings')} accessibilityRole="link" style={{ backgroundColor: c.soft, borderRadius: 12, padding: 12 }}>
        <T variant="small">🛂 {t('docs.nudge')}</T>
      </Pressable>
    );
  }
  return null;
}
