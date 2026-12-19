import { LegalLinks } from '@/components/legal-page';
import { legFlag } from '@/lib/flags';
import { legColor } from '@/lib/stop-colors';
import { partyMode } from '@/lib/party';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { AuthScreen } from '@/components/auth-screen';
import { DateField } from '@/components/date-field';
import { LangSwitch } from '@/components/lang-switch';
import { Btn, Card, Field, Hero, Loading, Screen, T } from '@/components/ui';
import { APP_NAME } from '@/lib/config';
import { useAuth } from '@/lib/auth';
import { addDays, fmtDate, isValidDay, nightsBetween, parseDay, toDay, today } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';

type Row = { id: string; name: string; start_date: string; end_date: string | null; legs: { id: string; name: string; nights: number; position: number; country: string | null; country_code: string | null }[] };

export default function Home() {
  const { session, ready } = useAuth();
  if (!ready) return <Loading />;
  if (!session) return <AuthScreen />;
  return <Trips />;
}

function Trips() {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [name, setName] = useState('');
  const [start, setStart] = useState(today());
  const [end, setEnd] = useState(toDay(addDays(new Date(), 7)));
  const [going, setGoing] = useState(1);
  const okDates = isValidDay(start) && isValidDay(end) && end >= start;
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('trips').select('id,name,start_date,end_date,legs(id,name,nights,position,country,country_code)').order('start_date');
    if (error) setErr(error.message); else setRows(data as Row[]);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const create = async () => {
    if (!name.trim() || !okDates) return;
    const { data, error } = await supabase.from('trips').insert({ name: name.trim(), start_date: start, end_date: end, party_size: going }).select('id').single();
    if (error) return setErr(error.message);
    setName('');
    router.push(`/trip/${data.id}`);
  };

  return (
    <Screen header={
      <Hero>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T variant="h3" style={{ color: c.heroInk, marginRight: 'auto' }}>{APP_NAME}</T>
          <LangSwitch />
          <Btn small kind="quiet" title={t('trips.signOut')} onPress={() => supabase.auth.signOut()} color={c.heroInk} style={{ borderColor: '#ffffff40' }} />
        </View>
        <T variant="h1" style={{ color: c.heroInk, marginTop: 28 }}>{t('trips.title')}</T>
      </Hero>
    }>
      <View style={{ gap: 12, marginTop: 20 }}>
        <Pressable onPress={() => router.push('/brainstorm')} accessibilityRole="link">
          {({ pressed }) => (
            <Card style={{ backgroundColor: c.accent, borderColor: c.accent, gap: 2, opacity: pressed ? 0.85 : 1 }}>
              <T variant="h3" style={{ color: c.accentInk }}>{t('brain.open')}</T>
              <T variant="small" style={{ color: c.accentInk }}>{t('brain.openSub')}</T>
            </Card>
          )}
        </Pressable>
        {err && <T style={{ color: c.danger }}>{t('common.error')} ({err})</T>}
        {rows === null ? <T variant="small" style={{ color: c.mute }}>{t('common.loading')}</T>
          : rows.length === 0 ? <T style={{ color: c.mute }}>{t('trips.empty')}</T>
          : rows.map((r) => {
            const legs = [...r.legs].sort((a, b) => a.position - b.position);
            const nights = r.end_date ? nightsBetween(r.start_date, r.end_date) : legs.reduce((s, l) => s + l.nights, 0);
            const s = parseDay(r.start_date);
            return (
              <Pressable key={r.id} onPress={() => router.push(`/trip/${r.id}`)} accessibilityRole="link">
                {({ pressed }) => (
                  <Card style={{ opacity: pressed ? 0.8 : 1, gap: 4 }}>
                    <T variant="h3">{r.name}</T>
                    <T variant="small" style={{ color: c.mute }}>
                      {fmtDate(s, i18n.language)} – {fmtDate(addDays(s, nights), i18n.language)} · {t('trips.nights', { count: nights })} · {legs.length ? t('trips.stops', { count: legs.length }) : t('trips.noStops')}
                    </T>
                    {legs.length > 0 && <T variant="label" numberOfLines={1}>{legs.map((l, i) => `${l.name}${legFlag(l) && (i === 0 || legFlag(legs[i - 1]) !== legFlag(l)) ? ` ${legFlag(l)}` : ''}`).join('  →  ')}</T>}
                    {legs.length > 0 && (
                      <View style={{ flexDirection: 'row', gap: 3, marginTop: 6, height: 8 }}>
                        {legs.map((l) => <View key={l.id} style={{ flexGrow: Math.max(1, l.nights), flexBasis: 0, borderRadius: 4, backgroundColor: legColor(legs, l.id) ?? c.sage }} />)}
                      </View>
                    )}
                  </Card>
                )}
              </Pressable>
            );
          })}
        <Card style={{ gap: 10, marginTop: 8, backgroundColor: c.soft }}>
          <T variant="h3">{t('trips.new')}</T>
          <Field placeholder={t('trips.namePh')} accessibilityLabel={t('trips.name')} value={name} onChangeText={setName} onSubmitEditing={create} />
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <T variant="label" style={{ color: c.mute }}>{t('trips.starts')}</T>
            <DateField value={start} onChange={(v) => { setStart(v); if (end < v) setEnd(v); }} label={t('trips.starts')} />
            <T variant="label" style={{ color: c.mute }}>{t('trips.ends')}</T>
            <DateField value={end} onChange={setEnd} label={t('trips.ends')} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <T variant="label" style={{ color: c.mute }}>{t('party.going')}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Btn small kind="ghost" title="−" label={t('party.less')} onPress={() => setGoing(Math.max(1, going - 1))} disabled={going <= 1} />
              <T variant="bold" style={{ minWidth: 28, textAlign: 'center' }}>{going}</T>
              <Btn small kind="ghost" title="+" label={t('party.more')} onPress={() => setGoing(Math.min(200, going + 1))} />
            </View>
            <T variant="small" style={{ color: c.mute }}>{t(`party.${partyMode(going)}`, { n: going })}</T>
            <View style={{ flex: 1 }} />
            <Btn title={t('trips.create')} onPress={create} disabled={!name.trim() || !okDates} />
          </View>
        </Card>
      </View>
      <LegalLinks />
    </Screen>
  );
}
