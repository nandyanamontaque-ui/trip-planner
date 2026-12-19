import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { LangSwitch } from '@/components/lang-switch';
import { Card, Hero, Screen, T } from '@/components/ui';
import { APP_NAME } from '@/lib/config';
import { useColors } from '@/lib/theme';

export function LegalPage({ kind }: { kind: 'privacy' | 'terms' }) {
  const { t } = useTranslation();
  const c = useColors();
  const body = t(kind === 'privacy' ? 'legal.privacyBody' : 'legal.termsBody', { returnObjects: true, app: APP_NAME }) as string[];
  return (
    <Screen header={
      <Hero>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="link">
            <T variant="label" style={{ color: c.heroInk }}>← {APP_NAME}</T>
          </Pressable>
          <LangSwitch />
        </View>
        <T variant="h1" style={{ color: c.heroInk, marginTop: 20, marginBottom: 24 }}>{t(`legal.${kind}`)}</T>
      </Hero>
    }>
      <Card style={{ marginTop: 20, gap: 10 }}>
        <T variant="small" style={{ color: c.mute }}>{t('legal.updated', { app: APP_NAME })}</T>
        {body.map((p, i) => p.startsWith('## ')
          ? <T key={i} variant="h3" style={{ marginTop: 8 }}>{p.slice(3).replace('{{app}}', APP_NAME)}</T>
          : <T key={i}>{p.replaceAll('{{app}}', APP_NAME)}</T>)}
      </Card>
    </Screen>
  );
}

export function LegalLinks() {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 18 }}>
      <Pressable onPress={() => router.push('/privacy')} accessibilityRole="link"><T variant="small" style={{ color: c.mute, textDecorationLine: 'underline' }}>{t('legal.privacy')}</T></Pressable>
      <Pressable onPress={() => router.push('/terms')} accessibilityRole="link"><T variant="small" style={{ color: c.mute, textDecorationLine: 'underline' }}>{t('legal.terms')}</T></Pressable>
    </View>
  );
}
