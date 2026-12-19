import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Btn, Mark, T } from '@/components/ui';
import { useColors } from '@/lib/theme';

/** Friendly page for links that go nowhere. */
export default function NotFound() {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14, backgroundColor: c.bg }}>
      <Mark size={56} />
      <T variant="h2" style={{ textAlign: 'center' }}>{t('notFound.title')}</T>
      <T style={{ color: c.mute, textAlign: 'center', maxWidth: 360 }}>{t('notFound.body')}</T>
      <Btn title={t('notFound.home')} onPress={() => router.replace('/')} />
    </View>
  );
}
