import { useTripPhoto } from '@/lib/trip-photo';
import type { Leg } from '@/lib/types';
import Svg, { Circle, Path } from 'react-native-svg';
import { LegalLinks } from '@/components/legal-page';
import { legFlag } from '@/lib/flags';
import { legColor, tripColor } from '@/lib/stop-colors';
import { partyMode } from '@/lib/party';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, View } from 'react-native';

import { AuthScreen } from '@/components/auth-screen';
import { Avatar } from '@/components/avatar';
import { Welcome } from '@/components/welcome';
import { DateField } from '@/components/date-field';
import { LangSwitch } from '@/components/lang-switch';
import { Btn, Card, Field, Hero, Loading, Screen, T, Wordmark } from '@/components/ui';
import { APP_NAME } from '@/lib/config';
import { useAuth } from '@/lib/auth';
import { addDays, fmtDate, isValidDay, nightsBetween, parseDay, toDay, today } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';
import { fonts } from '@/constants/theme';
import { useWebTitle } from '@/lib/web-title';
import { myPeople } from '@/lib/friends';
import { TabGlyph } from '@/components/tab-icons';

type Row = { id: string; name: string; start_date: string; end_date: string | null; dates_set?: boolean; rough_month?: string | null; cover_url?: string | null; legs: { id: string; name: string; nights: number; position: number; country: string | null; country_code: string | null }[] };

export default function Home() {
  useWebTitle(null);
  const { session, ready } = useAuth();
  if (!ready) return <Loading />;
  if (!session) return <SignedOut />;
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
  const [tbd, setTbd] = useState(false);
  const [month, setMonth] = useState<string | null>(null);
  const okDates = isValidDay(start) && isValidDay(end) && end >= start;
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('trips').select('id,name,start_date,end_date,dates_set,rough_month,cover_url,legs(id,name,nights,position,country,country_code)').order('start_date');
    if (error) setErr(error.message); else setRows(data as Row[]);
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  // My profile for the header photo. People who haven't set it up yet get the short setup once (they can skip it).
  const [me, setMe] = useState<{ id: string; display_name: string | null; avatar_url: string | null } | null>(null);
  const [reqs, setReqs] = useState(0);
  useFocusEffect(useCallback(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      const r = await supabase.from('profiles').select('id,display_name,avatar_url,onboarded').eq('id', data.user.id).maybeSingle();
      if (!r.data) return;
      if (r.data.onboarded === false) { router.push('/setup'); return; }
      setMe(r.data);
      // Friend requests waiting for me, shown as a badge on the Friends button.
      const ps = await myPeople();
      setReqs(ps.filter((p) => p.status === 'pending' && p.requested_by !== data.user!.id).length);
    })();
  }, []));

  const create = async () => {
    if (!name.trim() || (!tbd && !okDates)) return;
    // No dates yet: keep a placeholder start (the rough month, or next month) so the plan still has a shape.
    const next = new Date(); next.setDate(1); next.setMonth(next.getMonth() + 1);
    const row = tbd
      ? { name: name.trim(), start_date: month ? `${month}-01` : toDay(next), end_date: null, dates_set: false, rough_month: month, party_size: going }
      : { name: name.trim(), start_date: start, end_date: end as string | null, dates_set: true, rough_month: null as string | null, party_size: going };
    const { data, error } = await supabase.from('trips').insert(row).select('id').single();
    if (error) return setErr(error.message);
    setName('');
    router.push(`/trip/${data.id}`);
  };

  return (
    <Screen header={
      <Hero>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, rowGap: 10, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <View style={{ marginRight: 'auto' }}><Wordmark size={22} color={c.heroInk} /></View>
          <LangSwitch />
          <Pressable onPress={() => router.push('/friends')} accessibilityRole="link" accessibilityLabel={reqs ? `${t('friends.open')}: ${t('friends.requests', { count: reqs })}` : t('friends.open')}
            style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#ffffff40', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
            <TabGlyph name="crew" color={c.heroInk} accent={c.accent} size={20} />
            {reqs > 0 && <View style={{ position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><T variant="label" style={{ color: c.accentInk, fontSize: 11, lineHeight: 14 }}>{reqs}</T></View>}
          </Pressable>
          <Pressable onPress={() => router.push('/profile')} accessibilityRole="link" accessibilityLabel={t('profile.title')}
            style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
            {me && <Avatar id={me.id} name={me.display_name || '?'} size={40} ring="#ffffff60" url={me.avatar_url} />}
          </Pressable>
          <Pressable onPress={() => router.push('/settings')} accessibilityRole="link" accessibilityLabel={t('settings.open')}
            style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#ffffff40', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
            <GearIcon color={c.heroInk} />
          </Pressable>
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
          : (() => {
            const now = today();
            const endOf = (r: Row) => r.end_date ?? toDay(addDays(parseDay(r.start_date), r.legs.reduce((s, l) => s + l.nights, 0)));
            const upcoming = rows.filter((r) => endOf(r) >= now);
            const past = rows.filter((r) => endOf(r) < now).reverse();
            // Stub colors: each trip keeps its own, but two neighbors never share one.
            const bandOf = new Map<string, string>();
            [...upcoming, ...past].forEach((r, i, all) => {
              const prev = i > 0 ? bandOf.get(all[i - 1].id) : undefined;
              bandOf.set(r.id, tripColor(r.id, prev));
            });
            const card = (r: Row, isPast: boolean) => {
              const legs = [...r.legs].sort((a, b) => a.position - b.position);
              const nights = r.end_date ? nightsBetween(r.start_date, r.end_date) : legs.reduce((s, l) => s + l.nights, 0);
              const s = parseDay(r.start_date);
              const away = nightsBetween(now, r.start_date);
              const band = bandOf.get(r.id) ?? tripColor(r.id);
              return (
                <Pressable key={r.id} onPress={() => router.push(`/trip/${r.id}`)} accessibilityRole="link">
                  {({ pressed }) => (
                    // A trip looks like a ticket: the stub shows how long until you go.
                    <View style={{ flexDirection: 'row', borderRadius: 18, overflow: 'hidden', backgroundColor: c.card, borderWidth: 1, borderColor: c.line, opacity: pressed ? 0.85 : isPast ? 0.8 : 1 }}>
                      <View style={{ width: 84, backgroundColor: band, alignItems: 'center', justifyContent: 'center', paddingVertical: 14, overflow: 'hidden' }}>
                        <StubPhoto cover={r.cover_url ?? null} legs={legs as unknown as Leg[]} />
                        {r.dates_set === false
                          ? <>
                            <T style={{ fontSize: 26 }}>🗓️</T>
                            <T variant="label" style={{ color: '#ffffffd0', textAlign: 'center' }}>{t('trips.tbdShort')}</T>
                          </>
                          : isPast
                          ? <T style={{ fontSize: 26 }}>{legs.map(legFlag).find(Boolean) || '✓'}</T>
                          : away > 0
                            ? <>
                              <T style={{ color: '#fff', fontFamily: fonts.display, fontSize: away > 999 ? 24 : 32, lineHeight: 38 }}>{away}</T>
                              <T variant="label" style={{ color: '#ffffffd0' }}>{t('trips.daysToGo', { count: away })}</T>
                            </>
                            : <T variant="label" style={{ color: '#fff', textAlign: 'center', paddingHorizontal: 6 }}>{t('trips.happening')}</T>}
                      </View>
                      <View style={{ width: 0, borderLeftWidth: 2, borderStyle: 'dashed', borderColor: c.line, marginVertical: 10 }} />
                      <View style={{ flex: 1, padding: 14, gap: 4 }}>
                        <T variant="h3" numberOfLines={2}>{r.name}</T>
                        <T variant="small" style={{ color: c.mute }}>
                          {r.dates_set === false
                            ? [r.rough_month ? t('trips.around', { m: fmtDate(parseDay(`${r.rough_month}-01`), i18n.language, { month: 'long', year: 'numeric' }) }) : t('trips.datesTbd'), nights > 0 && t('trips.nights', { count: nights })].filter(Boolean).join(', ')
                            : `${fmtDate(s, i18n.language)} – ${fmtDate(addDays(s, nights), i18n.language)}, ${t('trips.nights', { count: nights })}`}
                        </T>
                        {legs.length > 0
                          ? <T variant="label" numberOfLines={1}>{legs.map((l, i) => `${l.name}${legFlag(l) && (i === 0 || legFlag(legs[i - 1]) !== legFlag(l)) ? ` ${legFlag(l)}` : ''}`).join('  →  ')}</T>
                          : <T variant="label" style={{ color: c.mute }}>{t('trips.noStops')}</T>}
                        {legs.length > 0 && (
                          <View style={{ flexDirection: 'row', gap: 3, marginTop: 6, height: 6 }}>
                            {legs.map((l) => <View key={l.id} style={{ flexGrow: Math.max(1, l.nights), flexBasis: 0, borderRadius: 3, backgroundColor: legColor(legs, l.id) ?? c.sage }} />)}
                          </View>
                        )}
                      </View>
                    </View>
                  )}
                </Pressable>
              );
            };
            return <>
              {upcoming.map((r) => card(r, false))}
              {past.length > 0 && <T variant="label" style={{ color: c.mute, marginTop: 12 }}>{t('trips.past')}</T>}
              {past.map((r) => card(r, true))}
            </>;
          })()}
        <Card style={{ gap: 10, marginTop: 8, backgroundColor: c.soft }}>
          <T variant="h3">{t('trips.new')}</T>
          <Field placeholder={t('trips.namePh')} accessibilityLabel={t('trips.name')} value={name} onChangeText={setName} onSubmitEditing={create} />
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Btn small kind={tbd ? 'ghost' : 'primary'} title={`📅 ${t('trips.haveDates')}`} onPress={() => setTbd(false)} />
            <Btn small kind={tbd ? 'primary' : 'ghost'} title={`🤷 ${t('trips.noDatesYet')}`} onPress={() => setTbd(true)} />
          </View>
          {tbd ? (
            <View style={{ gap: 6 }}>
              <T variant="label" style={{ color: c.mute }}>{t('trips.roughly')}</T>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Btn small kind={month ? 'ghost' : 'primary'} title={t('trips.noIdea')} onPress={() => setMonth(null)} />
                {Array.from({ length: 12 }, (_, i) => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() + i + 1); return x; }).map((x) => {
                  const k = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`;
                  return <Btn key={k} small kind={month === k ? 'primary' : 'ghost'} title={fmtDate(x, i18n.language, { month: 'short', year: 'numeric' })} onPress={() => setMonth(k)} />;
                })}
              </View>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <T variant="label" style={{ color: c.mute }}>{t('trips.starts')}</T>
              <DateField value={start} onChange={(v) => { setStart(v); if (end < v) setEnd(v); }} label={t('trips.starts')} />
              <T variant="label" style={{ color: c.mute }}>{t('trips.ends')}</T>
              <DateField value={end} onChange={setEnd} label={t('trips.ends')} />
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <T variant="label" style={{ color: c.mute }}>{t('party.going')}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Btn small kind="ghost" title="−" label={t('party.less')} onPress={() => setGoing(Math.max(1, going - 1))} disabled={going <= 1} />
              <T variant="bold" style={{ minWidth: 28, textAlign: 'center' }}>{going}</T>
              <Btn small kind="ghost" title="+" label={t('party.more')} onPress={() => setGoing(Math.min(200, going + 1))} />
            </View>
            <T variant="small" style={{ color: c.mute }}>{t(`party.${partyMode(going)}`, { n: going })}</T>
            <View style={{ flex: 1 }} />
            <Btn title={t('trips.create')} onPress={create} disabled={!name.trim() || (!tbd && !okDates)} />
          </View>
        </Card>
      </View>
      <LegalLinks />
    </Screen>
  );
}

function GearIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={3.2} stroke={color} strokeWidth={1.9} fill="none" />
      <Path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" stroke={color} strokeWidth={1.9} strokeLinecap="round" />
      <Circle cx={12} cy={12} r={6.6} stroke={color} strokeWidth={1.9} fill="none" />
    </Svg>
  );
}

/** First visit: the intro page. "Start" or "Sign in" opens the account form. */
function SignedOut() {
  const [form, setForm] = useState<null | 'up' | 'in'>(null);
  if (form) return <AuthScreen key={form} start={form} onBack={() => setForm(null)} />;
  return <Welcome onStart={() => setForm('up')} onSignIn={() => setForm('in')} />;
}

/** The trip's cover photo (or the automatic one of its main stop) behind the countdown, darkened so it stays readable. */
function StubPhoto({ cover, legs }: { cover: string | null; legs: Leg[] }) {
  const auto = useTripPhoto(cover ? [] : legs);
  const uri = cover ?? auto?.uri.replace(/\/\d+px-/, '/330px-');
  if (!uri) return null;
  return <>
    <Image source={{ uri }} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} accessibilityIgnoresInvertColors />
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(14,28,22,0.5)' }} />
  </>;
}
