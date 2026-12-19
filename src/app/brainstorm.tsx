import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { AuthScreen } from '@/components/auth-screen';
import { AiProgress } from '@/components/ai-progress';
import { DateField } from '@/components/date-field';
import { Btn, Card, Chip, Field, Hero, Loading, Screen, T } from '@/components/ui';
import { fonts } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { brainstorm, createTripFromIdea, getAllowance, type Allowance, type Progress, type TripIdea } from '@/lib/brainstorm';
import { addDays, fmtDate, parseDay, toDay } from '@/lib/dates';
import { flagFor } from '@/lib/flags';
import { partyMode } from '@/lib/party';
import { STOP_COLORS } from '@/lib/stop-colors';
import { useColors } from '@/lib/theme';

const VIBES = ['beach', 'nature', 'food', 'nightlife', 'culture', 'relax', 'adventure', 'romance', 'cities', 'shopping', 'wellness', 'festivals'] as const;
const BUDGETS = ['low', 'mid', 'high', 'any', 'custom'] as const;
const BUDGET_TEXT: Record<(typeof BUDGETS)[number], string> = {
  low: 'under $1,000', mid: '$1,000 to $2,500', high: 'over $2,500', any: 'not sure yet', custom: '',
};
const WHEN = ['anytime', 'year', 'season', 'month', 'date'] as const;
type When = (typeof WHEN)[number];
const SEASONS = ['spring', 'summer', 'fall', 'winter'] as const;
const SEASON_MONTH = { spring: 2, summer: 5, fall: 8, winter: 11 } as const; // month index the season starts
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const MODE_ICON = { start: '📍', flight: '✈️', bus: '🚌', car: '🚗', train: '🚆', ferry: '⛴️' } as const;

export default function BrainstormRoute() {
  const { session, ready } = useAuth();
  if (!ready) return <Loading />;
  if (!session) return <AuthScreen />;
  return <Brainstorm />;
}

function Pill({ on, text, onPress }: { on: boolean; text: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress}
      style={({ pressed }) => ({
        paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1,
        borderColor: on ? c.hero : c.line, backgroundColor: on ? c.hero : c.card, opacity: pressed ? 0.75 : 1,
      })}>
      <Text style={{ color: on ? c.heroInk : c.ink, fontFamily: fonts.bodyMed, fontSize: 14 }}>{text}</Text>
    </Pressable>
  );
}

function Stepper({ value, set, min, max, less, more }: { value: number; set: (n: number) => void; min: number; max: number; less: string; more: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Btn small kind="ghost" title="−" label={less} onPress={() => set(Math.max(min, value - 1))} disabled={value <= min} />
      <T variant="bold" style={{ minWidth: 28, textAlign: 'center' }}>{value}</T>
      <Btn small kind="ghost" title="+" label={more} onPress={() => set(Math.min(max, value + 1))} disabled={value >= max} />
    </View>
  );
}

function Brainstorm() {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const params = useLocalSearchParams<{ people?: string }>();
  const [people, setPeople] = useState(Math.max(1, Number(params.people) || 1));
  const [nights, setNights] = useState(7);
  const [start, setStart] = useState(toDay(addDays(new Date(), 60)));
  const years = [0, 1, 2].map((k) => new Date().getFullYear() + 1 + k);
  const [whenKind, setWhenKind] = useState<When>('anytime');
  const [year, setYear] = useState(years[0]);
  const [month, setMonth] = useState(new Date().getMonth());
  const [season, setSeason] = useState<(typeof SEASONS)[number]>('summer');
  // What the AI hears, and the start date a trip made from an idea gets (changeable after).
  const whenText = whenKind === 'date' ? fmtDate(parseDay(start), 'en', { month: 'long', day: 'numeric', year: 'numeric' })
    : whenKind === 'month' ? `sometime in ${MONTHS_EN[month]} ${year}`
    : whenKind === 'season' ? `${season} ${year} (northern hemisphere seasons)`
    : whenKind === 'year' ? `sometime in ${year}, flexible on the month` : 'flexible, anytime';
  const tripStart = whenKind === 'date' ? start
    : whenKind === 'month' ? toDay(new Date(year, month, 1))
    : whenKind === 'season' ? toDay(new Date(season === 'winter' ? year : year, SEASON_MONTH[season], season === 'winter' ? 21 : 20))
    : whenKind === 'year' ? toDay(new Date(year, 5, 1)) : toDay(addDays(new Date(), 60));
  const [budget, setBudget] = useState<(typeof BUDGETS)[number]>('any');
  const [vibes, setVibes] = useState<string[]>([]);
  const [customBudget, setCustomBudget] = useState('');
  const [other, setOther] = useState(false);
  const [otherVibe, setOtherVibe] = useState('');
  const [from, setFrom] = useState('');
  const [where, setWhere] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState<Progress | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<TripIdea[] | null>(null);
  const [saving, setSaving] = useState<number | null>(null);
  const [allow, setAllow] = useState<Allowance | null>(null);
  const refreshAllow = useCallback(() => { getAllowance().then(setAllow); }, []);
  useEffect(() => { refreshAllow(); }, [refreshAllow]);

  const toggleVibe = (v: string) => setVibes((xs) => (xs.includes(v) ? xs.filter((x) => x !== v) : [...xs, v]));

  const go = async () => {
    setBusy(true); setErr(null); setIdeas(null); setProg(null);
    try {
      const when = `${whenText}, ${nights} nights`;
      setIdeas(await brainstorm({ people, nights, when, budget: budget === 'custom' ? (customBudget ? `about $${customBudget} per person` : 'not sure yet') : BUDGET_TEXT[budget], vibes: other && otherVibe.trim() ? [...vibes, otherVibe.trim()] : vibes, from, where, notes, lang: i18n.language }, setProg));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      refreshAllow();
    }
  };

  const use = async (i: number) => {
    if (!ideas) return;
    setSaving(i); setErr(null);
    try {
      const id = await createTripFromIdea(ideas[i], tripStart, people);
      router.replace(`/trip/${id}`);
    } catch {
      setErr('save');
      setSaving(null);
    }
  };

  const shown = err ?? (allow?.plan === 'free' && allow.left === 0 ? 'limit_free' : null);
  const errText = shown && (['limit', 'limit_free', 'setup', 'credits', 'busy', 'refused', 'save'].includes(shown) ? t(`brain.err.${shown}`) : t('common.error'));

  return (
    <Screen header={
      <Hero>
        <Btn small kind="quiet" title={`← ${t('common.back')}`} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} color={c.heroInk} style={{ alignSelf: 'flex-start', borderColor: '#ffffff40' }} />
        <T variant="h1" style={{ color: c.heroInk, marginTop: 20 }}>✨ {t('brain.title')}</T>
        <T style={{ color: c.heroMute, marginTop: 6 }}>{t('brain.sub')}</T>
      </Hero>
    }>
      <View style={{ gap: 14, marginTop: 20 }}>
        <Card style={{ gap: 14 }}>
          <Row label={t('party.going')}>
            <Stepper value={people} set={setPeople} min={1} max={200} less={t('party.less')} more={t('party.more')} />
            <T variant="small" style={{ color: c.mute }}>{t(`party.${partyMode(people)}`, { n: people })}</T>
          </Row>
          <Row label={t('brain.nights')}>
            <Stepper value={nights} set={setNights} min={1} max={60} less={t('brain.lessNight')} more={t('brain.moreNight')} />
          </Row>
          <View style={{ gap: 8 }}>
            <T variant="label" style={{ color: c.mute }}>{t('brain.start')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {WHEN.map((w) => <Pill key={w} on={whenKind === w} text={t(`brain.when.${w}`)} onPress={() => setWhenKind(w)} />)}
            </View>
            {whenKind === 'date' && <DateField value={start} onChange={setStart} label={t('brain.start')} />}
            {whenKind === 'season' && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {SEASONS.map((x) => <Pill key={x} on={season === x} text={t(`brain.seasons.${x}`)} onPress={() => setSeason(x)} />)}
              </View>
            )}
            {whenKind === 'month' && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {MONTHS_EN.map((_, m) => <Pill key={m} on={month === m} text={fmtDate(new Date(2027, m, 1), i18n.language, { month: 'short' })} onPress={() => setMonth(m)} />)}
              </View>
            )}
            {(whenKind === 'month' || whenKind === 'season' || whenKind === 'year') && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {years.map((y) => <Pill key={y} on={year === y} text={String(y)} onPress={() => setYear(y)} />)}
              </View>
            )}
          </View>
          <View style={{ gap: 8 }}>
            <T variant="label" style={{ color: c.mute }}>{t('brain.budget')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {BUDGETS.map((b) => <Pill key={b} on={budget === b} text={t(`brain.budgets.${b}`)} onPress={() => setBudget(b)} />)}
            </View>
            {budget === 'custom' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <T variant="bold">$</T>
                <Field style={{ width: 140 }} keyboardType="number-pad" placeholder="1500" accessibilityLabel={t('brain.customBudget')}
                  value={customBudget} onChangeText={(v) => setCustomBudget(v.replace(/[^0-9]/g, '').slice(0, 7))} autoFocus />
                <T variant="small" style={{ color: c.mute }}>{t('brain.perPerson')}</T>
              </View>
            )}
          </View>
          <View style={{ gap: 8 }}>
            <T variant="label" style={{ color: c.mute }}>{t('brain.vibes')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {VIBES.map((v) => <Pill key={v} on={vibes.includes(v)} text={t(`brain.vibe.${v}`)} onPress={() => toggleVibe(v)} />)}
              <Pill on={other} text={t('brain.vibe.other')} onPress={() => setOther(!other)} />
            </View>
            {other && (
              <Field placeholder={t('brain.otherPh')} accessibilityLabel={t('brain.vibe.other')} value={otherVibe}
                onChangeText={(v) => setOtherVibe(v.slice(0, 40))} autoFocus />
            )}
          </View>
          <Field placeholder={t('brain.fromPh')} accessibilityLabel={t('brain.from')} value={from} onChangeText={setFrom} />
          <Field placeholder={t('brain.wherePh')} accessibilityLabel={t('brain.where')} value={where} onChangeText={setWhere} />
          <Field placeholder={t('brain.notesPh')} accessibilityLabel={t('brain.notes')} value={notes} onChangeText={setNotes} multiline
            style={{ minHeight: 70, paddingTop: 12, textAlignVertical: 'top' }} />
          <Btn title={busy ? t('brain.thinking') : ideas ? t('brain.again') : t('brain.go')} onPress={go} disabled={busy || (allow?.plan === 'free' && allow.left === 0)} />
          {allow && !busy && (
            <T variant="small" style={{ color: c.mute, textAlign: 'center' }}>
              {allow.plan === 'premium' ? t('brain.premium') : t('brain.left', { n: allow.left, of: allow.limit })}
            </T>
          )}
          {busy && <AiProgress p={prog} fallback={t('brain.wait')} />}
          {errText && <T style={{ color: c.danger }}>{errText}</T>}
        </Card>

        {ideas?.map((idea, i) => (
          <Card key={i} style={{ gap: 10 }}>
            <T variant="h2">{idea.title}</T>
            <T>{idea.pitch}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Chip tone="accent" text={t('brain.cost', { n: idea.cost_per_person.toLocaleString(i18n.language === 'es' ? 'es' : 'en-US') })} />
              <Chip tone="sage" text={t('trips.nights', { count: idea.stops.reduce((s, x) => s + x.nights, 0) })} />
            </View>
            <T variant="small" style={{ color: c.mute }}>{idea.cost_note}</T>
            <T variant="small" style={{ color: c.mute }}>☀️ {idea.best_time}</T>
            <View style={{ gap: 10, marginTop: 4 }}>
              {idea.stops.map((s, j) => {
                const col = STOP_COLORS[j % STOP_COLORS.length];
                return (
                  <View key={j} style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ width: 4, borderRadius: 2, backgroundColor: col }} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <T variant="bold">
                        {MODE_ICON[s.arrive_by] ?? '📍'} {s.name} {flagFor(s.country_code)}
                        <Text style={{ color: c.mute, fontFamily: fonts.body }}>  ·  {t('trips.nights', { count: s.nights })}</Text>
                      </T>
                      <T variant="small" style={{ color: c.mute }}>{s.why}</T>
                      <T variant="small">{s.highlights.map((h) => `• ${h}`).join('\n')}</T>
                    </View>
                  </View>
                );
              })}
            </View>
            <T variant="small" style={{ color: c.mute }}>{t('brain.useHelp', { date: fmtDate(parseDay(tripStart), i18n.language, { month: 'short', day: 'numeric', year: 'numeric' }) })}</T>
            <Btn title={saving === i ? t('brain.saving') : t('brain.use')} onPress={() => use(i)} disabled={saving !== null} />
          </Card>
        ))}
        {ideas && <T variant="small" style={{ color: c.mute, textAlign: 'center' }}>{t('brain.disclaimer')}</T>}
      </View>
    </Screen>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
      <T variant="label" style={{ color: c.mute, minWidth: 110 }}>{label}</T>
      {children}
    </View>
  );
}
