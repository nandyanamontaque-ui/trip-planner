import type { TFunction } from 'i18next';
import { legColor } from '@/lib/stop-colors';
import { partyMode, partySize } from '@/lib/party';
import { legFlag } from '@/lib/flags';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { rememberPhotos } from '@/components/avatar';
import { CoverPicker } from '@/components/cover-picker';
import { DateField } from '@/components/date-field';
import { DaysView } from '@/components/days-view';
import { LangSwitch } from '@/components/lang-switch';
import { BookingsView } from '@/components/bookings-view';
import { MoneyView } from '@/components/money-view';
import { TabGlyph, type TabIcon } from '@/components/tab-icons';
import { IdeasView } from '@/components/ideas-view';
import { MapView } from '@/components/map-view';
import { PeopleBar } from '@/components/people-bar';
import { RouteView } from '@/components/route-view';
import { Btn, Card, Hero, Loading, Screen, Segmented, T } from '@/components/ui';
import { fonts } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { useWebTitle } from '@/lib/web-title';
import { useTripPhoto } from '@/lib/trip-photo';
import { addDays, fmtDate, isValidDay, legRanges, nightsBetween, parseDay, toDay, today } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';
import { useTrip } from '@/lib/trip-data';
import { AskAI } from '@/components/ask-ai';

type Tab = 'route' | 'days' | 'ideas' | 'bookings' | 'money' | 'map';
const TABS = ['route', 'days', 'ideas', 'bookings', 'money', 'map'] as const;

export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, ready } = useAuth();
  useEffect(() => { if (ready && !session) router.replace('/'); }, [ready, session]);
  if (!ready || !session || !id) return <Loading />;
  return <TripInner id={id} />;
}

function TripInner({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const trip = useTrip(id);
  const narrow = useWindowDimensions().width < 560;
  const { data: d, error } = trip;
  // The open tab lives in the address (?tab=money), so links, refresh and the back button keep it.
  const params = useLocalSearchParams<{ tab?: string }>();
  const tab: Tab = (TABS as readonly string[]).includes(params.tab ?? '') ? (params.tab as Tab) : 'route';
  const setTab = (k: Tab) => router.setParams({ tab: k === 'route' ? undefined : k });
  useWebTitle(d?.trip.name);
  const [name, setName] = useState('');
  const [arm, setArm] = useState(false);
  const [editDates, setEditDates] = useState(false);
  useEffect(() => { if (d) setName(d.trip.name); }, [d?.trip.name]);
  // Profile photos for everyone on the trip, so avatars everywhere can show them.
  const photoKey = d?.members.map((m) => `${m.user_id}:${m.profiles?.avatar_url ?? ''}`).join() ?? '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (d) rememberPhotos(d.members.map((m) => ({ id: m.user_id, url: m.profiles?.avatar_url }))); }, [photoKey]);
  const [editName, setEditName] = useState(false);
  const photo = useTripPhoto(d?.legs ?? []);
  const [pickCover, setPickCover] = useState(false);
  const [menu, setMenu] = useState(false);
  const [people, setPeople] = useState(false);
  const cover = d?.trip.cover_url ? { uri: d.trip.cover_url, page: d.trip.cover_credit } : photo;
  useEffect(() => { if (!arm) return; const x = setTimeout(() => setArm(false), 4000); return () => clearTimeout(x); }, [arm]);

  if (!d) return error ? <Screen><T style={{ marginTop: 40 }}>{t('common.error')}</T><Btn title={t('common.back')} onPress={() => router.replace('/')} /></Screen> : <Loading />;

  const used = d.legs.reduce((s, l) => s + l.nights, 0);
  const tripNights = d.trip.end_date ? nightsBetween(d.trip.start_date, d.trip.end_date) : null;
  const nights = tripNights ?? used;
  const start = parseDay(d.trip.start_date);
  const r = legRanges(d.trip.start_date, d.legs.map((l) => l.nights));
  const away = nightsBetween(today(), d.trip.start_date);
  const ic = (n: TabIcon) => (on: boolean) => <TabGlyph name={n} color={on ? c.heroInk : c.mute} accent={on ? c.accent : 'transparent'} />;
  const saveName = () => { const v = name.trim(); if (v && v !== d.trip.name) trip.renameTrip(v); else setName(d.trip.name); };
  const del = async () => {
    if (!arm) return setArm(true);
    await supabase.from('trips').delete().eq('id', id);
    router.replace('/');
  };

  const tabBar = (
    <Segmented value={tab} onChange={setTab} options={[
      { key: 'route', icon: ic('route'), label: t('tabs.route') }, { key: 'days', icon: ic('days'), label: t('tabs.days') },
      { key: 'ideas', icon: ic('ideas'), label: partyMode(partySize(d)) === 'solo' ? t('tabs.wishlist') : t('tabs.ideas') },
      { key: 'bookings', icon: ic('bookings'), label: t('tabs.bookings') }, { key: 'money', icon: ic('money'), label: t('tabs.money') }, { key: 'map', icon: ic('map'), label: t('tabs.map') },
    ]} />
  );

  return (
    <Screen footer={narrow ? tabBar : undefined} header={
      <Hero photo={cover?.uri} credit={cover?.page ? (
        <Pressable onPress={() => Linking.openURL(cover.page!)} accessibilityRole="link">
          <T variant="label" style={{ color: c.mute, fontSize: 10 }}>{photoLabel(cover.page, t)}</T>
        </Pressable>
      ) : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" style={{ minHeight: 40, justifyContent: 'center', marginRight: 'auto' }}>
            <T variant="label" style={{ color: c.heroInk }}>← {t('trips.title')}</T>
          </Pressable>
          <Pressable onPress={() => setPickCover(!pickCover)} accessibilityRole="button" accessibilityLabel={t('cover.title')}
            style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: '#ffffff40', alignItems: 'center', justifyContent: 'center' }}>
            <TabGlyph name="photo" color={c.heroInk} accent={c.accent} size={20} />
          </Pressable>
          <LangSwitch />
          <Pressable onPress={() => { setMenu(!menu); setArm(false); }} accessibilityRole="button" accessibilityLabel={t('trips.options')} accessibilityState={{ expanded: menu }}
            style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#ffffff40', flexDirection: 'row', gap: 3, alignItems: 'center', justifyContent: 'center' }}>
            {[0, 1, 2].map((i) => <View key={i} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: c.heroInk }} />)}
          </Pressable>
        </View>
        {menu && (
          <Card style={{ marginTop: 10, gap: 4 }}>
            <T variant="label" style={{ color: c.mute, marginBottom: 2 }}>{t('trips.options')}</T>
            <MenuRow title={t('trips.rename')} onPress={() => { setMenu(false); setEditName(true); }} />
            <MenuRow title={t('trips.editDates')} onPress={() => { setMenu(false); setEditDates(true); }} />
            <MenuRow title={t('cover.title')} onPress={() => { setMenu(false); setPickCover(true); }} />
            <MenuRow title={partyMode(partySize(d)) === 'solo' ? t('party.bringSomeone') : d.trip.created_by === d.me ? t('people.manage') : t('people.invite')} onPress={() => { setMenu(false); setPeople(true); }} />
            {d.trip.created_by === d.me && (
              <View style={{ borderTopWidth: 1, borderTopColor: c.line, marginTop: 4, paddingTop: 4 }}>
                <MenuRow danger title={arm ? t('trips.deleteSure') : t('trips.delete')} onPress={del} />
                {d.members.length > 1 && <T variant="small" style={{ color: c.mute }}>{t('trips.deleteShared', { count: d.members.length - 1 })}</T>}
              </View>
            )}
          </Card>
        )}
        {editName ? (
          <TextInput value={name} onChangeText={setName} onBlur={() => { saveName(); setEditName(false); }} onSubmitEditing={() => { saveName(); setEditName(false); }} accessibilityLabel={t('trips.name')} autoFocus
            style={{ color: c.heroInk, fontFamily: fonts.display, fontSize: narrow ? 30 : 40, lineHeight: narrow ? 36 : 46, marginTop: 20, padding: 0, width: '100%' }} />
        ) : (
          <Pressable onPress={() => setEditName(true)} accessibilityRole="button" accessibilityLabel={`${t('trips.name')}: ${name}`} style={{ marginTop: 20 }}>
            <Text style={{ color: c.heroInk, fontFamily: fonts.display, fontSize: narrow ? 30 : 40, lineHeight: narrow ? 36 : 46 }}>{name}</Text>
          </Pressable>
        )}
        <Pressable onPress={() => setEditDates(!editDates)} accessibilityRole="button" accessibilityLabel={t('trips.editDates')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 10, alignSelf: 'flex-start' }}>
          <T style={{ color: c.heroInk, fontFamily: fonts.bodyBold }}>
            {d.trip.dates_set === false
              ? (d.trip.rough_month ? t('trips.around', { m: fmtDate(parseDay(`${d.trip.rough_month}-01`), i18n.language, { month: 'long', year: 'numeric' }) }) : t('trips.datesTbd'))
              : `${fmtDate(start, i18n.language)} – ${fmtDate(addDays(start, nights), i18n.language, { month: 'short', day: 'numeric', year: 'numeric' })}`}
          </T>
          <T variant="label" style={{ color: c.heroMute }}>{t('trips.nights', { count: nights })}, {t('trips.stops', { count: d.legs.length })}</T>
          {away > 0 && d.trip.dates_set !== false && (
            <View style={{ backgroundColor: c.sun, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
              <T variant="label" style={{ color: c.sunInk }}>{t('trips.inDays', { count: away })}</T>
            </View>
          )}
          <T variant="label" style={{ color: c.heroMute }}>✎</T>
        </Pressable>
        {editDates && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T variant="label" style={{ color: c.heroMute, width: narrow ? 44 : undefined }}>{t('trips.starts')}</T>
              <DateField dark value={d.trip.start_date} label={t('trips.starts')} onChange={(v) => {
                if (!isValidDay(v)) return;
                // Moving the start keeps the trip the same length.
                const len = d.trip.end_date ? nightsBetween(d.trip.start_date, d.trip.end_date) : null;
                trip.setDates(v, len != null && len >= 0 ? toDay(addDays(parseDay(v), len)) : d.trip.end_date);
              }} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T variant="label" style={{ color: c.heroMute, width: narrow ? 44 : undefined }}>{t('trips.ends')}</T>
              <DateField dark value={d.trip.end_date ?? ''} label={t('trips.ends')} onChange={(v) => isValidDay(v) && trip.setDates(d.trip.start_date, v)} />
            </View>
            {d.trip.dates_set !== false && (
              <Btn small kind="ghost" color={c.heroInk} title={`🤷 ${t('trips.clearDates')}`} onPress={() => { trip.clearDates(); setEditDates(false); }} />
            )}
          </View>
        )}
        {tripNights != null && used !== tripNights && (
          <T variant="label" style={{ color: used > tripNights ? c.accent : c.heroMute, marginTop: 6 }}>
            {used > tripNights ? t('trips.over', { a: used, n: used - tripNights }) : t('trips.planned', { a: used, b: tripNights })}
          </T>
        )}
        <Pressable onPress={() => router.push(`/recap/${d.trip.id}`)} accessibilityRole="link"
          style={({ pressed }) => ({ alignSelf: 'flex-start', marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 6,
            backgroundColor: (d.trip.end_date ?? d.trip.start_date) < today() ? c.accent : '#ffffff18', opacity: pressed ? 0.75 : 1 })}>
          <T variant="label" style={{ color: (d.trip.end_date ?? d.trip.start_date) < today() ? c.accentInk : c.heroInk }}>
            {(d.trip.end_date ?? d.trip.start_date) < today() ? t('recap.open') : t('recap.openPreview')}
          </T>
        </Pressable>
        <PeopleBar d={d} api={trip} open={people} onOpen={setPeople} />
        {d.legs.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 24 }} contentContainerStyle={{ flexGrow: 1 }}>
            {d.legs.map((l, i) => (
              <View key={l.id} style={{ flexGrow: Math.max(1, l.nights), flexBasis: 0, minWidth: 124 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: legColor(d.legs, l.id) ?? c.accent, borderWidth: 3, borderColor: c.heroInk }} />
                  <View style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: legColor(d.legs, l.id) ?? c.sage, opacity: 0.85 }} />
                </View>
                <T variant="bold" numberOfLines={1} style={{ color: c.heroInk, marginTop: 6, paddingRight: 6, fontFamily: fonts.displayMed }}>{l.name}{legFlag(l) ? ` ${legFlag(l)}` : ''}</T>
                <T variant="small" numberOfLines={1} style={{ color: c.heroMute, paddingRight: 6 }}>{d.trip.dates_set === false ? '' : `${fmtDate(r[i].start, i18n.language)} · `}{t('trips.nights', { count: l.nights })}</T>
              </View>
            ))}
          </ScrollView>
        )}
      </Hero>
    }>
      {!narrow && <View style={{ marginTop: 18, marginBottom: 16 }}>{tabBar}</View>}
      {narrow && <View style={{ height: 18 }} />}
      {error && <T variant="small" style={{ color: c.danger, marginBottom: 10 }}>{t('common.error')} ({error})</T>}
      {pickCover && <CoverPicker d={d} api={trip} onClose={() => setPickCover(false)} />}
      <ClaimGuest d={d} onClaim={(g) => trip.claimGuest(g)} />
      {d.offline && (
        <View style={{ backgroundColor: c.soft, borderRadius: 12, padding: 12, borderLeftWidth: 4, borderLeftColor: c.accent }}>
          <T variant="small">📴 {t('trips.offline')}</T>
        </View>
      )}
      {tab !== 'map' && <AskAI key={tab} d={d} api={trip} where={tab} />}
      {tab === 'route' && <RouteView d={d} api={trip} />}
      {tab === 'days' && <DaysView d={d} api={trip} />}
      {tab === 'ideas' && <IdeasView d={d} api={trip} />}
      {tab === 'bookings' && <BookingsView d={d} api={trip} />}
      {tab === 'money' && <MoneyView d={d} api={trip} />}
      {tab === 'map' && <MapView d={d} api={trip} />}
    </Screen>
  );
}

/** One line in the trip options menu. */
function MenuRow({ title, onPress, danger }: { title: string; onPress: () => void; danger?: boolean }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
      <T variant="bold" style={{ color: danger ? c.danger : c.ink }}>{title}</T>
    </Pressable>
  );
}

/** Someone who just joined may already be on the trip as a guest ("Simon"). One tap moves their splits and bookings to their account. */
function ClaimGuest({ d, onClaim }: { d: NonNullable<ReturnType<typeof useTrip>['data']>; onClaim: (g: string) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const [hide, setHide] = useState(false);
  const mine = d.guests.filter((g) => g.created_by !== d.me);
  if (hide || !mine.length || d.trip.created_by === d.me) return null;
  return (
    <View style={{ backgroundColor: c.soft, borderRadius: 12, padding: 12, gap: 8, borderLeftWidth: 4, borderLeftColor: c.sun, marginBottom: 10 }}>
      <T variant="bold">👋 {t('trips.claimT')}</T>
      <T variant="small" style={{ color: c.mute }}>{t('trips.claimB')}</T>
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {mine.map((g) => <Btn key={g.id} small title={t('trips.claimMe', { name: g.name })} onPress={() => onClaim(g.id)} />)}
        <Btn small kind="quiet" title={t('trips.claimNo')} onPress={() => setHide(true)} />
      </View>
    </View>
  );
}

/** "Photo by Ana on Unsplash", "Photo: Pexels" or "Photo: Wikipedia", from the saved credit link. */
function photoLabel(page: string, t: TFunction) {
  const by = decodeURIComponent(page.split('#by=')[1] ?? '');
  const site = page.includes('unsplash.com') ? 'Unsplash' : page.includes('pexels.com') ? 'Pexels' : null;
  if (site && by) return t('trips.photoBy', { name: by, site });
  if (site) return t('trips.photoSite', { site });
  return t('trips.photoCredit');
}
