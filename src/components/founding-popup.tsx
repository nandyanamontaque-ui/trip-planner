import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { FOUNDING } from '@/lib/config';
import { useMyPlan } from '@/lib/plan';
import { useColors } from '@/lib/theme';

import { canFound } from './legal-page';
import { Btn, T } from './ui';

const KEY = 'sendera.foundPopup';
const AGAIN_DAYS = 7;
// Pages where a pop-up would get in the way.
const SKIP = ['/founding', '/privacy', '/terms', '/join', '/recap', '/settings'];

/** A one-time nudge toward the Founding member offer on the website. Closable, and quiet for a week after. */
export function FoundingPopup() {
  const { t } = useTranslation();
  const c = useColors();
  const path = usePathname();
  const me = useMyPlan();
  const [open, setOpen] = useState(false);
  const skip = !canFound() || SKIP.some((p) => path.startsWith(p)) || (!!me.user && me.plan !== 'free');

  useEffect(() => {
    if (skip || !me.ready) return;
    let live = true;
    const timer = setTimeout(async () => {
      const last = Number(await AsyncStorage.getItem(KEY).catch(() => null)) || 0;
      if (live && Date.now() - last > AGAIN_DAYS * 86400000) setOpen(true);
    }, 6000);
    return () => { live = false; clearTimeout(timer); };
  }, [skip, me.ready]);

  const close = () => { setOpen(false); AsyncStorage.setItem(KEY, String(Date.now())).catch(() => {}); };
  if (!open || skip) return null;

  return (
    <Modal transparent animationType="fade" visible onRequestClose={close}>
      <Pressable onPress={close} accessibilityLabel={t('support.popClose')}
        style={{ flex: 1, backgroundColor: '#0b1a1480', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
        <Pressable onPress={() => {}} accessibilityRole="none" aria-modal role="dialog" aria-label={t('support.popT')}
          style={{ width: '100%', maxWidth: 420, backgroundColor: c.card, borderRadius: 24, overflow: 'hidden' }}>
          <View style={{ backgroundColor: c.hero, padding: 22, paddingRight: 56, gap: 6, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', right: -40, top: -50, width: 130, height: 130, borderRadius: 65, backgroundColor: c.sun, opacity: 0.9 }} />
            <T variant="small" style={{ color: c.accent, fontFamily: fonts.bodyBold }}>🌱 {t('support.popTag', { spots: FOUNDING.spots })}</T>
            <T variant="h2" style={{ color: c.heroInk }}>{t('support.popT')}</T>
          </View>
          <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={t('support.popClose')} hitSlop={8}
            style={{ position: 'absolute', right: 12, top: 12, width: 36, height: 36, borderRadius: 18, backgroundColor: '#ffffffe6', alignItems: 'center', justifyContent: 'center' }}>
            <T variant="bold" style={{ color: '#16324a', fontSize: 18, lineHeight: 20 }}>✕</T>
          </Pressable>
          <View style={{ padding: 22, gap: 12 }}>
            <T style={{ lineHeight: 24 }}>{t('support.popB', { price: FOUNDING.price, normal: FOUNDING.normal, spots: FOUNDING.spots })}</T>
            {(['f1', 'f3', 'f4'] as const).map((k) => (
              <View key={k} style={{ flexDirection: 'row', gap: 10 }}>
                <T variant="bold" style={{ color: c.hero }}>✓</T>
                <T style={{ flex: 1 }}>{t(`support.${k}`)}</T>
              </View>
            ))}
            <Btn title={t('support.popGo')} onPress={() => { close(); router.push('/founding'); }} style={{ marginTop: 4 }} />
            <Btn kind="quiet" title={t('support.popLater')} onPress={close} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
