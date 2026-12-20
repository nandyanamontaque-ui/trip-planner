import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { findBookings, getAllowance, searchLinks, type BookResult, type Progress } from '@/lib/brainstorm';
import { addDays, legRanges, parseDay, toDay } from '@/lib/dates';
import { partySize } from '@/lib/party';
import { useColors } from '@/lib/theme';
import type { TripData, useTrip } from '@/lib/trip-data';

import { PremiumLink, TripPassButton } from './premium';
import { AiProgress } from './ai-progress';
import { Btn, Card, Field, T } from './ui';
import { TabGlyph } from './tab-icons';

type Api = ReturnType<typeof useTrip>;
type Kind = 'flight' | 'stay';

/** Premium: the AI searches for real flights and stays for a stop. Everyone gets prefilled search links. */
export function FindBookings({ d, api, startOpen, onClose }: { d: TripData; api: Api; startOpen?: boolean; onClose?: () => void }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [open, setOpen] = useState(!!startOpen);
  const [premium, setPremium] = useState<boolean | null>(null);
  const [kind, setKind] = useState<Kind>('flight');
  const [leg, setLeg] = useState(0);
  const [from, setFrom] = useState('');
  const [roundTrip, setRoundTrip] = useState(true);
  const [budget, setBudget] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState<Progress | null>(null);
  const [res, setRes] = useState<BookResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<number[]>([]);

  useEffect(() => { if (premium === null) getAllowance(d.trip.id).then((a) => setPremium(!!a && a.plan !== 'free')); }, [premium, d.trip.id]);

  if (!d.legs.length) return null;
  const i = Math.min(leg, d.legs.length - 1);
  const L = d.legs[i];
  const r = legRanges(d.trip.start_date, d.legs.map((l) => l.nights));
  const s0 = parseDay(d.trip.start_date);
  const arrive = toDay(addDays(s0, r[i].firstDay));
  const leave = toDay(addDays(s0, r[i].firstDay + L.nights));
  const tripEnd = toDay(addDays(s0, d.legs.reduce((n, l) => n + l.nights, 0)));
  const to = [L.name, L.country].filter(Boolean).join(', ');
  const people = partySize(d);
  const start = arrive;
  const end = kind === 'stay' ? leave : roundTrip ? tripEnd : '';
  const links = searchLinks(kind, from.trim(), to, start, end, kind === 'flight' && roundTrip, people);

  const pill = (on: boolean, text: string, onPress: () => void, key: string) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ borderWidth: 1, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.hero : c.card, borderRadius: 20, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' }}>
      <T variant="label" style={{ color: on ? c.heroInk : c.ink }}>{text}</T>
    </Pressable>
  );
  const label = (s: string) => <T variant="label" style={{ color: c.mute, marginTop: 4 }}>{s}</T>;
  const reset = () => { setRes(null); setErr(null); setSaved([]); };

  const go = async () => {
    if (kind === 'flight' && !from.trim()) { setErr(t('bookAi.needFrom')); return; }
    setBusy(true); setErr(null); setRes(null); setSaved([]); setProg(null);
    try {
      setRes(await findBookings({
        trip_id: d.trip.id, kind, from: from.trim(), to, start, end, round_trip: kind === 'flight' && roundTrip,
        budget: budget.trim(), notes: notes.trim(), people, lang: i18n.language,
      }, setProg));
    } catch (e) {
      const code = e instanceof Error ? e.message : 'failed';
      if (code === 'premium_only') setPremium(false);
      setErr(t(`bookAi.err.${code}`, { defaultValue: t('common.error') }));
    } finally { setBusy(false); }
  };

  const save = (k: number) => {
    const o = res!.options[k];
    api.saveBooking({
      kind, title: o.title.slice(0, 200), leg_id: L.id, start_date: start, start_time: null,
      end_date: kind === 'stay' ? leave : null, end_time: null,
      from_place: kind === 'flight' ? from.trim().slice(0, 200) || null : null, to_place: kind === 'flight' ? to.slice(0, 200) : null,
      address: kind === 'stay' ? o.provider.slice(0, 400) || null : null, confirmation: null, link: o.url || null,
      notes: t('bookAi.savedNote', { price: o.price_text, details: o.details }).slice(0, 2000),
      travelers: d.members.map((m) => m.user_id),
    });
    setSaved((x) => [...x, k]);
  };

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 1, borderColor: c.accent, backgroundColor: c.card, paddingVertical: 12, paddingHorizontal: 14, opacity: pressed ? 0.8 : 1 })}>
        <TabGlyph name="spark" color={c.ink} accent={c.accent} size={20} />
        <T variant="bold" style={{ flex: 1, fontSize: 15 }}>{t('bookAi.open')}</T>
        {premium === false && (
          <View style={{ backgroundColor: c.accent, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
            <T variant="label" style={{ color: c.accentInk, fontSize: 11 }}>{t('bookAi.premium')}</T>
          </View>
        )}
      </Pressable>
    );
  }

  return (
    <Card style={{ gap: 8, borderColor: c.accent }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}><TabGlyph name="spark" color={c.ink} accent={c.accent} size={20} /><T variant="bold">{t('bookAi.title')}</T></View>
        <Btn small kind="quiet" title={t('ai.close')} onPress={() => (onClose ? onClose() : setOpen(false))} />
      </View>
      <T variant="small" style={{ color: c.mute }}>{t('bookAi.sub')}</T>

      <View style={{ flexDirection: 'row', gap: 6 }}>
        {pill(kind === 'flight', t('bookAi.flights'), () => { setKind('flight'); reset(); }, 'f')}
        {pill(kind === 'stay', t('bookAi.stays'), () => { setKind('stay'); reset(); }, 's')}
      </View>

      {kind === 'flight' && <>
        {label(t('bookAi.from'))}
        <Field value={from} onChangeText={(v) => { setFrom(v); setErr(null); }} placeholder={t('bookAi.fromPh')} accessibilityLabel={t('bookAi.from')} />
      </>}
      {label(kind === 'flight' ? t('bookAi.to') : t('bookAi.stayIn'))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {d.legs.map((l, j) => pill(j === i, l.name, () => { setLeg(j); setRoundTrip(j === 0); reset(); }, l.id))}
      </View>
      {kind === 'flight' && (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {pill(!roundTrip, t('bookAi.oneWay'), () => setRoundTrip(false), 'ow')}
          {pill(roundTrip, t('bookAi.roundTrip'), () => setRoundTrip(true), 'rt')}
        </View>
      )}

      {premium === false ? (
        <View style={{ gap: 6, padding: 12, borderRadius: 12, backgroundColor: c.soft }}>
          <T variant="bold">🔒 {t('bookAi.lockTitle')}</T>
          <T variant="small" style={{ color: c.mute }}>{t('bookAi.lockSub')}</T>
          <TripPassButton tripId={d.trip.id} />
          <PremiumLink />
        </View>
      ) : <>
        {label(t('bookAi.budget'))}
        <Field value={budget} onChangeText={setBudget} placeholder={kind === 'flight' ? t('bookAi.budgetFlightPh') : t('bookAi.budgetStayPh')} accessibilityLabel={t('bookAi.budget')} />
        <Field value={notes} onChangeText={setNotes} placeholder={t('bookAi.notesPh')} accessibilityLabel={t('bookAi.notesPh')} />
        {busy
          ? <AiProgress p={prog} fallback={t('bookAi.wait')} />
          : <Btn title={res ? t('bookAi.again') : t('bookAi.go')} onPress={go} disabled={premium === null} style={{ alignSelf: 'flex-start' }} />}
      </>}
      {err && <T variant="small" style={{ color: c.danger }}>{err}</T>}

      {res && <>
        {!!res.summary && <T variant="small">{res.summary}</T>}
        {res.options.map((o, k) => (
          <View key={k} style={{ gap: 4, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
            <T variant="bold">{o.title}</T>
            {!!o.provider && <T variant="small" style={{ color: c.mute }}>{o.provider}</T>}
            <T style={{ fontFamily: fonts.bodyBold }}>{o.price_text}</T>
            {!!o.details && <T variant="small">{o.details}</T>}
            {!!o.why && <T variant="small" style={{ color: c.mute, fontStyle: 'italic' }}>{o.why}</T>}
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              {!!o.url && <Btn small kind="ghost" title={t('bookAi.view')} onPress={() => Linking.openURL(o.url)} />}
              <Btn small kind={saved.includes(k) ? 'quiet' : 'primary'} title={saved.includes(k) ? t('bookAi.savedIt') : t('bookAi.saveIt')}
                disabled={saved.includes(k)} onPress={() => save(k)} />
            </View>
          </View>
        ))}
        <T variant="label" style={{ color: c.mute }}>{t('bookAi.pricesNote')}</T>
      </>}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
        <T variant="label" style={{ color: c.mute }}>{t('bookAi.compare')}</T>
        {links.map((l) => <Btn key={l.name} small kind="ghost" title={`${l.name} ↗`} onPress={() => Linking.openURL(l.url)} />)}
      </View>
    </Card>
  );
}
