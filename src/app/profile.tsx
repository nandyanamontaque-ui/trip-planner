import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Avatar, rememberPhotos } from '@/components/avatar';
import { MyBucketList } from '@/components/bucket-list';
import { TravelCalendar } from '@/components/travel-calendar';
import { CountryPicker, FlagList, TravelStats, UsernameField } from '@/components/profile-parts';
import { Btn, Card, Field, Hero, Loading, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { countryName } from '@/lib/countries';
import { flagFor } from '@/lib/flags';
import { loadProfile, MAP_COLORS, pastTripCountries, pickAvatar, saveProfile, setVisited, setWish, type TravelProfile } from '@/lib/profile';
import { useColors } from '@/lib/theme';
import { useWebTitle } from '@/lib/web-title';
import { myPeople } from '@/lib/friends';

/** Your travel profile: photo, name, bio, home country and every country you've been to. */
export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  useWebTitle(t('profile.title'));
  const c = useColors();
  const { session, ready } = useAuth();
  const uid = session?.user.id;
  const [p, setP] = useState<TravelProfile | null>(null);
  const [countries, setCountries] = useState<string[]>([]);
  const [wishes, setWishes] = useState<string[]>([]);
  const [bucketTab, setBucketTab] = useState<'exp' | 'places'>('exp');
  // Open or closed is remembered on this device.
  const [bucketOpen, setBucketOpen] = useState(true);
  useEffect(() => { AsyncStorage.getItem('sendera.bucket.open').then((v) => { if (v === '0') setBucketOpen(false); }).catch(() => {}); }, []);
  const toggleBucket = (open: boolean) => { setBucketOpen(open); AsyncStorage.setItem('sendera.bucket.open', open ? '1' : '0').catch(() => {}); };
  const [calOpen, setCalOpen] = useState(true);
  useEffect(() => { AsyncStorage.getItem('sendera.travelCal.open').then((v) => { if (v === '0') setCalOpen(false); }).catch(() => {}); }, []);
  const toggleCal = (open: boolean) => { setCalOpen(open); AsyncStorage.setItem('sendera.travelCal.open', open ? '1' : '0').catch(() => {}); };
  const [friendCount, setFriendCount] = useState<number | null>(null);
  const [suggest, setSuggest] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (ready && !session) { router.replace('/'); return; }
    if (!uid) return;
    loadProfile(uid).then((r) => { if (r) { setP(r.profile); setCountries(r.countries); setWishes(r.wishes); } });
    pastTripCountries().then(setSuggest).catch(() => {});
    myPeople().then((ps) => setFriendCount(ps.filter((x) => x.status === 'accepted').length)).catch(() => {});
  }, [uid, ready, session]);

  if (!p || !uid) return <Loading />;

  const patch = async (x: Partial<TravelProfile>) => {
    setP({ ...p, ...x });
    const { error } = await saveProfile(uid, x);
    setMsg(error ? t(error.code === '23505' ? 'profile.userTaken' : 'common.error') : t('profile.saved'));
    setTimeout(() => setMsg(null), 2000);
  };
  const toggle = async (code: string) => {
    const on = !countries.includes(code);
    setCountries(on ? [...countries, code] : countries.filter((k) => k !== code));
    const { error } = await setVisited(code, on);
    if (error) { setCountries(countries); setMsg(t('common.error')); }
  };
  const toggleWish = async (code: string) => {
    const on = !wishes.includes(code);
    setWishes(on ? [...wishes, code] : wishes.filter((k) => k !== code));
    const { error } = await setWish(code, on);
    if (error) { setWishes(wishes); setMsg(t('common.error')); }
  };
  const photo = async () => {
    const r = await pickAvatar(uid);
    if (!r) return;
    if (r.error) { setMsg(t(r.error === 'tooBig' ? 'profile.photoBig' : 'common.error')); return; }
    rememberPhotos([{ id: uid, url: r.url }]);
    patch({ avatar_url: r.url! });
  };

  return (
    <Screen header={
      <Hero>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="link" style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
          <T variant="label" style={{ color: c.heroInk }}>← {t('common.back')}</T>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 18 }}>
          <Pressable onPress={photo} accessibilityRole="button" accessibilityLabel={t('profile.photo')}>
            <Avatar id={uid} name={p.display_name || '?'} size={72} ring={c.heroInk} url={p.avatar_url} />
            <View style={{ position: 'absolute', right: -2, bottom: -2, width: 26, height: 26, borderRadius: 13, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
              <T variant="label" style={{ color: c.accentInk, fontSize: 13 }}>✎</T>
            </View>
          </Pressable>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T variant="h1" style={{ color: c.heroInk }} numberOfLines={2}>{p.display_name || t('profile.noName')}</T>
            {p.username && <T variant="label" style={{ color: c.heroMute }}>@{p.username}</T>}
            {p.home_country && <T variant="small" style={{ color: c.heroMute }}>{flagFor(p.home_country)} {t('profile.from', { place: countryName(p.home_country, i18n.language) })}</T>}
          </View>
        </View>
        {p.bio ? <T style={{ color: c.heroInk, marginTop: 12 }}>{p.bio}</T> : null}
      </Hero>
    }>
      <View style={{ gap: 14, marginTop: 20 }}>
        {msg && <T variant="small" style={{ color: c.sage }}>{msg}</T>}
        {editing ? (
          <AboutForm p={p} onSave={(x) => { patch(x); setEditing(false); }} onCancel={() => setEditing(false)} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Btn kind="ghost" small title={t('profile.editAbout')} onPress={() => setEditing(true)} />
            <Btn kind="ghost" small title={friendCount == null ? t('friends.title') : t('friends.countBtn', { count: friendCount })} onPress={() => router.push('/friends')} />
          </View>
        )}
        <Card style={{ gap: 12 }}>
          <T variant="h3">{t('profile.whereBeen')}</T>
          <TravelStats countries={countries} wish={wishes} color={p.map_color} />
          {countries.length > 0 && <FlagList codes={countries} />}
          <View style={{ gap: 6, marginTop: 4 }}>
            <T variant="label" style={{ color: c.mute }}>{t('profile.mapColor')}</T>
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              {MAP_COLORS.map((col, i) => {
                const picked = (p.map_color ?? MAP_COLORS[0]) === col;
                return (
                  <Pressable key={col} onPress={() => patch({ map_color: i === 0 ? null : col })} accessibilityRole="radio" accessibilityState={{ checked: picked }} aria-checked={picked}
                    accessibilityLabel={t('profile.colorName', { n: i + 1 })}
                    style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: col, borderWidth: 3, borderColor: picked ? c.ink : 'transparent' }} />
                );
              })}
            </View>
          </View>
        </Card>
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T variant="h3" style={{ flex: 1 }}>{t('travelCal.title')}</T>
            <Btn small kind="quiet" title={calOpen ? t('bucket.hide') : t('bucket.show')} onPress={() => toggleCal(!calOpen)} />
          </View>
          {calOpen && <TravelCalendar />}
        </Card>
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T variant="h3" style={{ flex: 1 }}>{t('profile.wishTitle')}</T>
            <Btn small kind="quiet" title={bucketOpen ? t('bucket.hide') : t('bucket.show')} onPress={() => toggleBucket(!bucketOpen)} />
          </View>
          {bucketOpen && <>
          <View style={{ flexDirection: 'row', gap: 6 }} accessibilityRole="tablist">
            {(['exp', 'places'] as const).map((k) => {
              const on = bucketTab === k;
              return (
                <Pressable key={k} onPress={() => setBucketTab(k)} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on}
                  style={{ flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.hero : c.soft }}>
                  <T variant="bold" style={{ color: on ? c.heroInk : c.ink }}>{t(k === 'exp' ? 'bucket.tabExp' : 'bucket.tabPlaces')}</T>
                </Pressable>
              );
            })}
          </View>
          {bucketTab === 'exp' ? <>
            <T variant="small" style={{ color: c.mute }}>{t('bucket.sub')}</T>
            <MyBucketList userId={uid} />
          </> : <>
            <T variant="small" style={{ color: c.mute }}>{t('profile.wishSub')}</T>
            {wishes.length > 0 ? <FlagList codes={wishes} /> : <T variant="small" style={{ color: c.mute }}>{t('profile.wishNone')}</T>}
            <CountryPicker value={wishes} onToggle={toggleWish} />
          </>}
          </>}
        </Card>
        <Card style={{ gap: 10 }}>
          <T variant="h3">{t('profile.addCountries')}</T>
          <T variant="small" style={{ color: c.mute }}>{t('profile.addCountriesSub')}</T>
          <CountryPicker value={countries} onToggle={toggle} suggest={suggest} />
        </Card>
        <T variant="small" style={{ color: c.mute }}>{t('profile.privacy')}</T>
      </View>
    </Screen>
  );
}

export function AboutForm({ p, onSave, onCancel }: { p: TravelProfile; onSave: (x: Partial<TravelProfile>) => void; onCancel?: () => void }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [name, setName] = useState(p.display_name ?? '');
  const [user, setUser] = useState(p.username ?? '');
  const [userOk, setUserOk] = useState(true);
  const [bio, setBio] = useState(p.bio ?? '');
  const [home, setHome] = useState<string | null>(p.home_country);
  return (
    <Card style={{ gap: 10 }}>
      <T variant="label" style={{ color: c.mute }}>{t('settings.name')}</T>
      <Field value={name} onChangeText={setName} accessibilityLabel={t('settings.name')} maxLength={60} />
      <T variant="label" style={{ color: c.mute }}>{t('profile.username')}</T>
      <UsernameField value={user} onChange={setUser} mine={p.username} onStatus={setUserOk} />
      <T variant="label" style={{ color: c.mute }}>{t('profile.bio')}</T>
      <Field value={bio} onChangeText={setBio} placeholder={t('profile.bioPh')} accessibilityLabel={t('profile.bio')} maxLength={200} multiline />
      <T variant="label" style={{ color: c.mute }}>{t('profile.home')}{home ? `: ${flagFor(home)} ${countryName(home, i18n.language)}` : ''}</T>
      <CountryPicker single value={home ? [home] : []} onToggle={(k) => setHome(k === home ? null : k)} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn title={t('common.save')} disabled={!name.trim() || !userOk || (!!user && user.length < 3)} onPress={() => onSave({ display_name: name.trim(), username: user || null, bio: bio.trim() || null, home_country: home })} />
        {onCancel && <Btn kind="ghost" title={t('common.cancel')} onPress={onCancel} />}
      </View>
    </Card>
  );
}
