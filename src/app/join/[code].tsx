import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { AuthScreen } from '@/components/auth-screen';
import { Btn, Loading, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';

export default function Join() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session, ready } = useAuth();
  const { t } = useTranslation();
  const c = useColors();
  const [bad, setBad] = useState<null | 'bad' | 'pending' | 'closed'>(null);

  useEffect(() => {
    if (!session || !code) return;
    supabase.rpc('request_join', { p_code: code }).then(({ data, error }) => {
      const r = data as { status: string; trip?: string } | null;
      if (!error && r?.status === 'joined' && r.trip) router.replace(`/trip/${r.trip}`);
      else setBad(r?.status === 'pending' ? 'pending' : r?.status === 'closed' ? 'closed' : 'bad');
    });
  }, [session, code]);

  if (!ready) return <Loading />;
  if (!session) return <AuthScreen note={t('join.signInFirst')} />;
  return (
    <Screen>
      <View style={{ marginTop: 60, gap: 16 }}>
        <T variant="h2">{bad ? t(`join.${bad}`) : t('join.title')}</T>
        {bad && <Btn title={t('trips.title')} onPress={() => router.replace('/')} />}
        {!bad && <T style={{ color: c.mute }}>…</T>}
      </View>
    </Screen>
  );
}
