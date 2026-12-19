import { TheirBucketList } from '@/components/bucket-list';
import { loadBucket, type BucketItem } from '@/lib/bucket';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { FlagList, TravelStats } from '@/components/profile-parts';
import { Btn, Card, Hero, Loading, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { countryName } from '@/lib/countries';
import { flagFor } from '@/lib/flags';
import { addFriend, myPeople, removeFriend, type Person } from '@/lib/friends';
import { loadProfile, tripsTogether, type TravelProfile } from '@/lib/profile';
import { useColors } from '@/lib/theme';

/** Someone else's travel profile (people you share a trip with). Shared countries are highlighted. */
export default function PersonProfile() {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const me = session?.user.id;
  const [p, setP] = useState<TravelProfile | null | undefined>(undefined);
  const [countries, setCountries] = useState<string[]>([]);
  const [mine, setMine] = useState<string[]>([]);
  const [wishes, setWishes] = useState<string[]>([]);
  const [myWishes, setMyWishes] = useState<string[]>([]);
  const [trips, setTrips] = useState<{ id: string; name: string }[]>([]);
  const [dreams, setDreams] = useState<BucketItem[]>([]);
  const [myDreams, setMyDreams] = useState<BucketItem[]>([]);
  const [rel, setRel] = useState<Person | null>(null);

  useEffect(() => {
    if (!id) return;
    if (me && id === me) { router.replace('/profile'); return; }
    loadProfile(id).then((r) => { setP(r?.profile ?? null); setCountries(r?.countries ?? []); setWishes(r?.wishes ?? []); });
    if (me) loadProfile(me).then((r) => { setMine(r?.countries ?? []); setMyWishes(r?.wishes ?? []); });
    tripsTogether(id).then(setTrips).catch(() => {});
    loadBucket(id).then(setDreams).catch(() => {});
    if (me) loadBucket(me).then(setMyDreams).catch(() => {});
    myPeople().then((ps) => setRel(ps.find((x) => x.id === id) ?? null)).catch(() => {});
  }, [id, me]);

  if (p === undefined) return <Loading />;
  const both = countries.filter((k) => mine.includes(k));
  const bothWant = wishes.filter((k) => myWishes.includes(k));
  const iveBeen = wishes.filter((k) => mine.includes(k));
  return (
    <Screen header={
      <Hero>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="link" style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
          <T variant="label" style={{ color: c.heroInk }}>← {t('common.back')}</T>
        </Pressable>
        {p && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 18 }}>
            <Avatar id={p.id} name={p.display_name || '?'} size={72} ring={c.heroInk} url={p.avatar_url} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T variant="h1" style={{ color: c.heroInk }} numberOfLines={2}>{p.display_name || '?'}</T>
              {p.username && <T variant="label" style={{ color: c.heroMute }}>@{p.username}</T>}
              {p.home_country && <T variant="small" style={{ color: c.heroMute }}>{flagFor(p.home_country)} {t('profile.from', { place: countryName(p.home_country, i18n.language) })}</T>}
            </View>
          </View>
        )}
        {p?.bio ? <T style={{ color: c.heroInk, marginTop: 12 }}>{p.bio}</T> : null}
        {p && me && (
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
            {rel?.status === 'accepted'
              ? <Btn small kind="ghost" color={c.heroInk} title={`✓ ${t('friends.title')}`} onPress={() => router.push('/friends')} />
              : rel?.status === 'pending' && rel.requested_by === me
                ? <Btn small kind="ghost" color={c.heroInk} title={t('friends.sent')} onPress={() => removeFriend(id!).then(() => setRel({ ...rel, status: null, requested_by: null }))} />
                : <Btn small title={rel?.status === 'pending' ? t('friends.accept') : `+ ${t('friends.add')}`}
                    onPress={async () => { const s = await addFriend(id!); if (s) setRel({ ...(rel ?? { id: id!, username: p.username, display_name: p.display_name, avatar_url: p.avatar_url, status: null, requested_by: null }), status: s, requested_by: s === 'pending' ? me : rel?.requested_by ?? null }); }} />}
          </View>
        )}
      </Hero>
    }>
      {!p ? <Card style={{ marginTop: 20 }}><T>{t('profile.notVisible')}</T></Card> : (
        <View style={{ gap: 14, marginTop: 20 }}>
          <Card style={{ gap: 12 }}>
            <T variant="h3">{t('profile.whereBeen')}</T>
            {countries.length || wishes.length ? <TravelStats countries={countries} shared={both} wish={wishes} color={p.map_color} /> : <T style={{ color: c.mute }}>{t('profile.noneYet')}</T>}
            {both.length > 0 && <T variant="bold">🤝 {t('profile.bothBeen', { count: both.length })}</T>}
            {countries.length > 0 && <FlagList codes={countries} highlight={both} />}
          </Card>
          {(wishes.length > 0 || dreams.length > 0) && (
            <Card style={{ gap: 10 }}>
              <T variant="h3">{t('profile.wishTitle')}</T>
              <TheirBucketList items={dreams} mine={myDreams} />
              {bothWant.length > 0 && <T variant="bold">✨ {t('profile.bothWant', { count: bothWant.length })}</T>}
              {iveBeen.length > 0 && <T variant="small" style={{ color: c.mute }}>{t('profile.youCouldShow', { count: iveBeen.length })}</T>}
              {wishes.length > 0 && <FlagList codes={wishes} highlight={bothWant} />}
            </Card>
          )}
          {trips.length > 0 && (
            <Card style={{ gap: 8 }}>
              <T variant="h3">{t('profile.together')}</T>
              {trips.map((x) => (
                <Pressable key={x.id} onPress={() => router.push(`/trip/${x.id}`)} accessibilityRole="link" style={{ minHeight: 36, justifyContent: 'center' }}>
                  <T style={{ color: c.hero, textDecorationLine: 'underline' }}>{x.name}</T>
                </Pressable>
              ))}
            </Card>
          )}
        </View>
      )}
    </Screen>
  );
}
