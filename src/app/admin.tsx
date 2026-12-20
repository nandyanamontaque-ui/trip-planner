import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Btn, Card, Chip, Field, Hero, Loading, Screen, T } from '@/components/ui';
import { fmtDate } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';
import { useWebTitle } from '@/lib/web-title';

type AdminUser = {
  id: string;
  display_name: string | null;
  username: string | null;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  provider: string | null;
  plan: string;
  trips_created: number;
  trips_joined: number;
};

/** Private signup list. The database function checks the admin account server-side. */
export default function Admin() {
  const { t, i18n } = useTranslation();
  useWebTitle(t('admin.title'));
  const c = useColors();
  const [rows, setRows] = useState<AdminUser[] | null>(null);
  const [denied, setDenied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');

  const load = useCallback(async () => {
    setFailed(false);
    const r = await supabase.rpc('admin_users');
    if (r.error) {
      if ((r.error.message || '').includes('not_admin')) setDenied(true);
      else setFailed(true);
      setRows([]);
      return;
    }
    setDenied(false);
    setRows((r.data as AdminUser[]) ?? []);
  }, []);

  useEffect(() => { load(); }, [load]);

  const stats = useMemo(() => {
    const all = rows ?? [];
    const startToday = new Date(); startToday.setHours(0, 0, 0, 0);
    const weekAgo = new Date(startToday); weekAgo.setDate(weekAgo.getDate() - 6);
    return {
      total: all.length,
      today: all.filter((u) => new Date(u.created_at) >= startToday).length,
      week: all.filter((u) => new Date(u.created_at) >= weekAgo).length,
      paid: all.filter((u) => u.plan !== 'free').length,
    };
  }, [rows]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows ?? [];
    return (rows ?? []).filter((u) => [u.display_name, u.username, u.email].some((v) => (v || '').toLowerCase().includes(needle)));
  }, [rows, q]);

  const when = (s: string) => fmtDate(new Date(s), i18n.language, { month: 'short', day: 'numeric', year: 'numeric' });
  const planLabel = (plan: string) => plan === 'plus' ? t('admin.plus') : plan === 'premium' ? t('admin.premium') : t('admin.free');

  if (rows === null) return <Loading />;

  return (
    <Screen header={
      <Hero>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))} accessibilityRole="link" style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
          <T variant="label" style={{ color: c.heroInk }}>← {t('common.back')}</T>
        </Pressable>
        <T variant="h1" style={{ color: c.heroInk, marginTop: 18 }}>{t('admin.title')}</T>
        <T variant="small" style={{ color: c.heroMute, marginTop: 4 }}>{t('admin.sub')}</T>
      </Hero>
    }>
      <View style={{ gap: 14, marginTop: 20 }}>
        {denied ? (
          <Card><T>{t('admin.denied')}</T></Card>
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {([
                [stats.total, t('admin.total')],
                [stats.today, t('admin.today')],
                [stats.week, t('admin.week')],
                [stats.paid, t('admin.paid')],
              ] as const).map(([n, label]) => (
                <Card key={label} style={{ flexBasis: '47%', flexGrow: 1, gap: 2 }}>
                  <T variant="h2">{n}</T>
                  <T variant="small" style={{ color: c.mute }}>{label}</T>
                </Card>
              ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Field value={q} onChangeText={setQ} placeholder={t('admin.search')} accessibilityLabel={t('admin.search')} autoCapitalize="none" style={{ flex: 1, minWidth: 0, width: 10 }} />
              <Btn kind="ghost" title={t('admin.refresh')} onPress={load} />
            </View>

            {failed && <T style={{ color: c.danger }}>{t('admin.loadErr')}</T>}
            {!failed && shown.length === 0 && <T style={{ color: c.mute }}>{t('admin.none')}</T>}

            {shown.map((u) => (
              <Card key={u.id} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T variant="bold">{u.display_name || u.username || u.email || '—'}</T>
                    {!!u.email && <T variant="small" style={{ color: c.mute }}>{u.email}</T>}
                  </View>
                  <Chip text={planLabel(u.plan)} tone={u.plan === 'free' ? 'soft' : 'accent'} />
                </View>
                <T variant="small" style={{ color: c.mute }}>
                  {t('admin.joined', { d: when(u.created_at) })}
                  {u.provider ? ` · ${t('admin.via', { p: u.provider })}` : ''}
                </T>
                <T variant="small" style={{ color: c.mute }}>
                  {u.last_sign_in_at ? t('admin.lastSeen', { d: when(u.last_sign_in_at) }) : t('admin.never')}
                  {` · ${t('admin.trips', { n: u.trips_created })} · ${t('admin.inTrips', { n: u.trips_joined })}`}
                </T>
              </Card>
            ))}
          </>
        )}
      </View>
    </Screen>
  );
}
