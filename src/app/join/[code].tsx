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
  const [bad, setBad] = useState(false);

  useEffect(() => {
    if (!session || !code) return;
    supabase.rpc('join_trip', { p_code: code }).then(({ data, error }) => {
      if (error || !data) setBad(true);
      else router.replace(`/trip/${data}`);
    });
  }, [session, code]);

  if (!ready) return <Loading />;
  if (!session) return <AuthScreen note={t('join.signInFirst')} />;
  return (
    <Screen>
      <View style={{ marginTop: 60, gap: 16 }}>
        <T variant="h2">{bad ? t('join.bad') : t('join.title')}</T>
        {bad && <Btn title={t('trips.title')} onPress={() => router.replace('/')} />}
        {!bad && <T style={{ color: c.mute }}>…</T>}
      </View>
    </Screen>
  );
}
