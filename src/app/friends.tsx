import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Share, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Btn, Card, Field, Hero, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { WEB_URL } from '@/lib/config';
import { addFriend, findPeople, myPeople, removeFriend, type Person } from '@/lib/friends';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';
import { useWebTitle } from '@/lib/web-title';

/** Friends: find people by username, answer requests, and see who you travel with. */
export default function FriendsScreen() {
  const { t } = useTranslation();
  useWebTitle(t('friends.title'));
  const c = useColors();
  const { session, ready } = useAuth();
  const me = session?.user.id;
  const [people, setPeople] = useState<Person[] | null>(null);
  const { add } = useLocalSearchParams<{ add?: string }>();
  const [q, setQ] = useState(add ? `@${String(add).slice(0, 20)}` : '');
  const [hits, setHits] = useState<Person[] | null>(null);
  const [myName, setMyName] = useState<string | null>(null);
  const [arm, setArm] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(() => { myPeople().then(setPeople); }, []);
  useEffect(() => {
    if (ready && !session) { router.replace('/'); return; }
    if (!me) return;
    load();
    supabase.from('profiles').select('username').eq('id', me).maybeSingle().then(({ data }) => setMyName(data?.username ?? null));
    const ch = supabase.channel(`friends:${me}:${Math.random().toString(36).slice(2, 8)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, load).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [me, ready, session, load]);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    const short = q.trim().replace(/^@/, '').length < 2;
    timer.current = setTimeout(() => { if (short) setHits(null); else findPeople(q).then(setHits); }, short ? 0 : 250);
  }, [q]);

  const act = async (p: Person) => {
    const s = await addFriend(p.id);
    if (!s) return;
    setHits((h) => h?.map((x) => (x.id === p.id ? { ...x, status: s, requested_by: s === 'pending' ? me ?? null : x.requested_by } : x)) ?? h);
    load();
  };
  const drop = async (p: Person) => {
    if (arm !== p.id) { setArm(p.id); setTimeout(() => setArm(null), 4000); return; }
    setArm(null);
    await removeFriend(p.id);
    setHits((h) => h?.map((x) => (x.id === p.id ? { ...x, status: null, requested_by: null } : x)) ?? h);
    load();
  };
  const shareMe = async () => {
    if (!myName) { router.push('/profile'); return; }
    const msg = t('friends.shareMsg', { user: myName, url: `${WEB_URL}/friends?add=${myName}` });
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && !(navigator as any).share) {
      await navigator.clipboard?.writeText(msg).catch(() => {});
      return;
    }
    Share.share({ message: msg }).catch(() => {});
  };

  const all = people ?? [];
  const incoming = all.filter((p) => p.status === 'pending' && p.requested_by !== me);
  const outgoing = all.filter((p) => p.status === 'pending' && p.requested_by === me);
  const friends = all.filter((p) => p.status === 'accepted');
  const suggested = all.filter((p) => !p.status && (p.trips ?? 0) > 0).sort((a, b) => (b.trips ?? 0) - (a.trips ?? 0));
  const name = (p: Person) => p.display_name || (p.username ? `@${p.username}` : '?');

  const action = (p: Person) => {
    if (p.status === 'accepted') return <Btn small kind="quiet" title={arm === p.id ? t('friends.removeSure') : t('friends.remove')} onPress={() => drop(p)} />;
    if (p.status === 'pending' && p.requested_by === me) return <Btn small kind="quiet" title={arm === p.id ? t('friends.cancelSure') : t('friends.sent')} onPress={() => drop(p)} />;
    if (p.status === 'pending') return (
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Btn small title={t('friends.accept')} onPress={() => act(p)} />
        <Btn small kind="quiet" title={t('friends.decline')} onPress={() => removeFriend(p.id).then(load)} />
      </View>
    );
    return <Btn small title={t('friends.add')} onPress={() => act(p)} />;
  };
  const row = (p: Person, sub?: string) => (
    <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}>
      <Pressable onPress={() => router.push(`/u/${p.id}`)} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 }}>
        <Avatar id={p.id} name={p.display_name || p.username || '?'} size={40} url={p.avatar_url} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T variant="bold" numberOfLines={1}>{name(p)}</T>
          {(p.username || sub) && <T variant="small" style={{ color: c.mute }} numberOfLines={1}>{[p.username && p.display_name ? `@${p.username}` : null, sub].filter(Boolean).join(' · ')}</T>}
        </View>
      </Pressable>
      {action(p)}
    </View>
  );

  return (
    <Screen header={
      <Hero>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="link" style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
          <T variant="label" style={{ color: c.heroInk }}>← {t('common.back')}</T>
        </Pressable>
        <T variant="h1" style={{ color: c.heroInk, marginTop: 18 }}>{t('friends.title')}</T>
        <T style={{ color: c.heroMute }}>{t('friends.sub')}</T>
      </Hero>
    }>
      <View style={{ gap: 14, marginTop: 20 }}>
        <Card style={{ gap: 10 }}>
          <T variant="h3">{t('friends.find')}</T>
          <Field value={q} onChangeText={setQ} placeholder={t('friends.findPh')} autoCapitalize="none" autoCorrect={false} accessibilityLabel={t('friends.find')} />
          {hits && hits.length === 0 && <T variant="small" style={{ color: c.mute }}>{t('friends.noOne')}</T>}
          {hits?.map((p) => row(p))}
          <Pressable onPress={shareMe} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center' }}>
            <T variant="label" style={{ color: c.hero, textDecorationLine: 'underline' }}>{myName ? t('friends.shareMine', { user: myName }) : t('friends.pickName')}</T>
          </Pressable>
        </Card>
        {incoming.length > 0 && (
          <Card style={{ gap: 6, borderLeftWidth: 6, borderLeftColor: c.accent }}>
            <T variant="h3">{t('friends.requests', { count: incoming.length })}</T>
            {incoming.map((p) => row(p))}
          </Card>
        )}
        <Card style={{ gap: 6 }}>
          <T variant="h3">{t('friends.yours', { count: friends.length })}</T>
          {people === null ? <T variant="small" style={{ color: c.mute }}>{t('common.loading')}</T>
            : friends.length === 0 ? <T variant="small" style={{ color: c.mute }}>{t('friends.none')}</T>
            : friends.map((p) => row(p, p.trips ? t('friends.tripsTogether', { count: p.trips }) : undefined))}
          {outgoing.length > 0 && <>
            <T variant="label" style={{ color: c.mute, marginTop: 8 }}>{t('friends.waiting')}</T>
            {outgoing.map((p) => row(p))}
          </>}
        </Card>
        {suggested.length > 0 && (
          <Card style={{ gap: 6 }}>
            <T variant="h3">{t('friends.suggested')}</T>
            <T variant="small" style={{ color: c.mute }}>{t('friends.suggestedSub')}</T>
            {suggested.map((p) => row(p, t('friends.tripsTogether', { count: p.trips })))}
          </Card>
        )}
        <T variant="small" style={{ color: c.mute }}>{t('friends.privacy')}</T>
      </View>
    </Screen>
  );
}
