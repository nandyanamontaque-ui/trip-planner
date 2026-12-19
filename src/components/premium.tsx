import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { PAY_LINKS } from '@/lib/config';
import { canPay, payUrl, useMyPlan, type PayKey } from '@/lib/plan';
import { useColors } from '@/lib/theme';

import { Btn, T } from './ui';

// Prices Dyana set on 2026-12-19. Upgrade opens the Stripe Payment Link when it's set in config (web only).
export const PRICES = { month: '$4.99', year: '$29.99', pass: '$9.99' };
type PlanKey = 'year' | 'month' | 'pass';

/** What Premium gets you, with the three ways to pay. Used on Settings and wherever a lock shows. */
export function PremiumCard({ isPremium }: { isPremium: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const [pick, setPick] = useState<PlanKey>('year');
  const [asked, setAsked] = useState(false);
  const me = useMyPlan();
  const upgrade = () => {
    const k: PayKey | null = pick === 'year' ? 'premiumYear' : pick === 'month' ? 'premiumMonth' : null;
    if (k && canPay(k) && me.user) Linking.openURL(payUrl(PAY_LINKS[k], me.user));
    else setAsked(true);
  };
  const perks = ['ai', 'book', 'cover', 'ask', 'later'] as const;
  const plans: { k: PlanKey; price: string; sub: string; tag?: string }[] = [
    { k: 'year', price: PRICES.year, sub: t('premium.perYear'), tag: t('premium.save') },
    { k: 'month', price: PRICES.month, sub: t('premium.perMonth') },
    { k: 'pass', price: PRICES.pass, sub: t('premium.passSub') },
  ];
  return (
    <View style={{ backgroundColor: c.hero, borderRadius: 22, padding: 20, gap: 14, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', right: -50, top: -60, width: 150, height: 150, borderRadius: 75, backgroundColor: c.sun, opacity: 0.85 }} />
      <View style={{ gap: 4, paddingRight: 70 }}>
        <T variant="h2" style={{ color: c.heroInk }}>{isPremium ? t('premium.youHave') : t('premium.title')}</T>
        <T variant="small" style={{ color: c.heroMute }}>{t('premium.sub')}</T>
      </View>
      <View style={{ gap: 10 }}>
        {perks.map((p) => (
          <View key={p} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
              <T variant="small" style={{ color: c.accentInk, fontFamily: fonts.bodyBold }}>✓</T>
            </View>
            <View style={{ flex: 1 }}>
              <T variant="bold" style={{ color: c.heroInk }}>{t(`premium.perk.${p}`)}</T>
              <T variant="small" style={{ color: c.heroMute }}>{t(`premium.perk.${p}Sub`)}</T>
            </View>
          </View>
        ))}
      </View>
      <T variant="small" style={{ color: c.heroMute }}>{t('premium.free')}</T>
      {!isPremium && (
        <>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {plans.map((p) => {
              const on = pick === p.k;
              return (
                <Pressable key={p.k} onPress={() => setPick(p.k)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}
                  style={{ flexGrow: 1, flexBasis: 140, borderRadius: 16, borderWidth: 2, borderColor: on ? c.accent : '#ffffff30', backgroundColor: on ? '#ffffff14' : 'transparent', padding: 12, gap: 2 }}>
                  {p.tag && <T variant="small" style={{ color: c.accent, fontFamily: fonts.bodyBold }}>{p.tag}</T>}
                  <T variant="h3" style={{ color: c.heroInk }}>{p.price}</T>
                  <T variant="small" style={{ color: c.heroMute }}>{p.sub}</T>
                </Pressable>
              );
            })}
          </View>
          <Btn title={t('premium.upgrade')} onPress={upgrade} />
          {asked && <T variant="small" style={{ color: c.accent }}>{t(pick === 'pass' ? 'premium.passSoon' : 'premium.soon')}</T>}
        </>
      )}
    </View>
  );
}

/** Buy a Trip Pass for this trip ($9.99 once, Premium for everyone on it). Web only. */
export function TripPassButton({ tripId }: { tripId: string }) {
  const { t } = useTranslation();
  const me = useMyPlan();
  if (!canPay('tripPass') || !me.user) return null;
  return (
    <Btn small title={t('premium.passBuy', { price: PRICES.pass })} onPress={() => Linking.openURL(payUrl(PAY_LINKS.tripPass, me.user, tripId))} style={{ alignSelf: 'flex-start' }} />
  );
}

/** A small "See what's in Premium" link for locked features. */
export function PremiumLink() {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <Pressable onPress={() => router.push('/pricing')} accessibilityRole="link" style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
      <T variant="label" style={{ color: c.hero, textDecorationLine: 'underline' }}>{t('premium.see')}</T>
    </Pressable>
  );
}
