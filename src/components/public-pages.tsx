import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, Text, useWindowDimensions, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { APP_NAME, FOUNDING, FOUNDING_URL, PAY_LINKS } from '@/lib/config';
import { anyPay, canPay, payUrl, useMyPlan, type PayKey } from '@/lib/plan';
import { useColors } from '@/lib/theme';

import { LangSwitch } from './lang-switch';
import { canFound, LegalLinks } from './legal-page';
import { TabGlyph, type TabIcon } from './tab-icons';
import { PRICES } from './premium';
import { Btn, Hero, Mark, Screen, T } from './ui';
import { useWebTitle } from '@/lib/web-title';

const goHome = () => router.replace('/');

/** Header and footer shared by the public Features and Pricing pages. */
function Shell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  const { t } = useTranslation();
  useWebTitle(title);
  const c = useColors();
  return (
    <Screen header={
      <Hero>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pressable onPress={goHome} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Mark size={32} />
            <Text style={{ color: c.heroInk, fontFamily: fonts.wordmark, fontSize: 24, lineHeight: 30 }}>{APP_NAME}</Text>
          </Pressable>
          <LangSwitch />
        </View>
        <View style={{ flexDirection: 'row', gap: 18, marginTop: 18 }}>
          <NavLink to="/features" label={t('pages.features')} />
          <NavLink to="/pricing" label={t('pages.pricing')} />
        </View>
        <View style={{ marginTop: 26, marginBottom: 28, gap: 10, maxWidth: 640 }}>
          <Text accessibilityRole="header" style={{ color: c.heroInk, fontFamily: fonts.display, fontSize: 40, lineHeight: 46 }}>{title}</Text>
          <T style={{ color: c.heroMute, fontSize: 17, lineHeight: 26 }}>{sub}</T>
        </View>
      </Hero>
    }>
      <View style={{ gap: 22, marginTop: 8 }}>{children}</View>
      <View style={{ backgroundColor: c.hero, borderRadius: 20, padding: 22, gap: 12, alignItems: 'flex-start', marginTop: 28 }}>
        <Text style={{ color: c.heroInk, fontFamily: fonts.display, fontSize: 26, lineHeight: 32 }}>{t('welcome.endT')}</Text>
        <T style={{ color: c.heroMute }}>{t('welcome.endB')}</T>
        <Btn title={t('welcome.start')} onPress={goHome} style={{ marginTop: 4 }} />
      </View>
      <LegalLinks />
    </Screen>
  );
}

function NavLink({ to, label }: { to: '/features' | '/pricing'; label: string }) {
  const c = useColors();
  return (
    <Pressable onPress={() => router.push(to)} accessibilityRole="link">
      <T variant="label" style={{ color: c.heroInk, textDecorationLine: 'underline' }}>{label}</T>
    </Pressable>
  );
}

/** Every feature, grouped. Add new ones here as they ship. */
const GROUPS: { key: string; icon: TabIcon; items: { key: string; premium?: boolean }[] }[] = [
  { key: 'plan', icon: 'route', items: [{ key: 'route' }, { key: 'days' }, { key: 'places' }, { key: 'map' }, { key: 'order' }, { key: 'pace' }, { key: 'weather' }] },
  { key: 'together', icon: 'crew', items: [{ key: 'invite' }, { key: 'ideas' }, { key: 'fair' }, { key: 'wishlist' }, { key: 'bucket' }, { key: 'live' }, { key: 'caption' }, { key: 'comfort' }] },
  { key: 'money', icon: 'money', items: [{ key: 'split' }, { key: 'currency' }, { key: 'settle' }, { key: 'cash' }, { key: 'converter' }, { key: 'receipt' }, { key: 'tips' }] },
  { key: 'bookings', icon: 'bookings', items: [{ key: 'bookings' }, { key: 'email' }, { key: 'packList' }, { key: 'docs' }, { key: 'reminders' }, { key: 'status' }] },
  { key: 'ai', icon: 'spark', items: [{ key: 'brainstorm' }, { key: 'ask' }, { key: 'budget', premium: true }, { key: 'find', premium: true }, { key: 'cover', premium: true }] },
  { key: 'after', icon: 'recap', items: [{ key: 'recap' }] },
];

export function FeaturesPage() {
  const { t } = useTranslation();
  const c = useColors();
  const wide = useWindowDimensions().width >= 760;
  return (
    <Shell title={t('pages.featuresTitle')} sub={t('pages.featuresSub')}>
      {GROUPS.map((g) => (
        <View key={g.key} style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
              <TabGlyph name={g.icon} color={c.ink} accent={c.accent} size={28} />
            </View>
            <T variant="h2">{t(`pages.g.${g.key}`)}</T>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {g.items.map((it) => (
              <View key={it.key} style={{ flexBasis: wide ? '31%' : '100%', flexGrow: wide ? 0 : 1, backgroundColor: c.card, borderRadius: 16, borderWidth: 1, borderColor: c.line, padding: 16, gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T variant="bold" style={{ flex: 1 }}>{t(`pages.f.${it.key}`)}</T>
                  {it.premium && <Pill text={t('pages.premiumTag')} />}
                </View>
                <T variant="small" style={{ color: c.mute, lineHeight: 20 }}>{t(`pages.f.${it.key}Sub`)}</T>
              </View>
            ))}
          </View>
        </View>
      ))}
      <Btn kind="ghost" title={t('pages.seePricing')} onPress={() => router.push('/pricing')} style={{ alignSelf: 'flex-start' }} />
    </Shell>
  );
}

function Pill({ text }: { text: string }) {
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.accent, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
      <T variant="label" style={{ color: c.accentInk, fontSize: 12 }}>{text}</T>
    </View>
  );
}

// Premium Plus prices are Claude's proposal (2026-12-19), not final until Dyana confirms.
const PLUS = { month: '$9.99', year: '$59.99' };

export function PricingPage() {
  const { t } = useTranslation();
  const c = useColors();
  const wide = useWindowDimensions().width >= 860;
  const me = useMyPlan();
  const paying = anyPay();
  const buy = (k: PayKey) => {
    if (!me.user) { router.push('/'); return; }
    Linking.openURL(payUrl(PAY_LINKS[k], me.user));
  };
  const plans = [
    { key: 'free', price: '$0', per: t('pages.forever'), alt: '', perks: ['free1', 'free2', 'free3', 'free4', 'free5'], hot: false },
    { key: 'premium', price: PRICES.month, per: t('premium.perMonth'), alt: t('pages.premiumAlt', { year: PRICES.year, pass: PRICES.pass }), perks: ['prem1', 'prem2', 'prem3', 'prem6', 'prem4', 'prem5'], hot: true },
    { key: 'plus', price: PLUS.month, per: t('premium.perMonth'), alt: t('pages.plusAlt', { year: PLUS.year }), perks: ['plus1', 'plus5', 'plus2', 'plus8', 'plus3', 'plus4', 'plus6', 'plus7'], hot: false },
  ];
  return (
    <Shell title={t('pages.pricingTitle')} sub={t('pages.pricingSub')}>
      {canFound() && (
        <Pressable onPress={() => router.push('/founding')} accessibilityRole="link"
          style={({ pressed }) => ({ backgroundColor: c.accent, borderRadius: 16, padding: 16, gap: 4, opacity: pressed ? 0.85 : 1 })}>
          <T variant="bold" style={{ color: c.accentInk }}>🌱 {t('support.bannerT', { price: FOUNDING.price })}</T>
          <T variant="small" style={{ color: c.accentInk }}>{t('support.bannerB', { spots: FOUNDING.spots })}</T>
        </Pressable>
      )}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 14, alignItems: 'stretch' }}>
        {plans.map((p) => {
          const dark = p.hot;
          const ink = dark ? c.heroInk : c.ink, mute = dark ? c.heroMute : c.mute;
          return (
            <View key={p.key} style={{ flex: wide ? 1 : undefined, backgroundColor: dark ? c.hero : c.card, borderRadius: 22, borderWidth: dark ? 0 : 1, borderColor: c.line, padding: 22, gap: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <T variant="h3" style={{ color: ink }}>{t(`pages.plan.${p.key}`)}</T>
                {p.hot && <Pill text={t('pages.popular')} />}
              </View>
              <View style={{ gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
                  <Text style={{ fontFamily: fonts.display, fontSize: 40, lineHeight: 44, color: ink }}>{p.price}</Text>
                  <T variant="small" style={{ color: mute, marginBottom: 6 }}>{p.per}</T>
                </View>
                {!!p.alt && <T variant="small" style={{ color: mute }}>{p.alt}</T>}
              </View>
              <T variant="small" style={{ color: mute }}>{t(`pages.plan.${p.key}Sub`)}</T>
              {paying && (me.plan === p.key ? (
                <View style={{ alignSelf: 'flex-start', backgroundColor: dark ? '#ffffff22' : c.soft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                  <T variant="bold" style={{ color: ink }}>✓ {t('pages.yourPlan')}</T>
                </View>
              ) : p.key === 'free' ? (
                !me.user && <Btn kind="ghost" title={t('pages.startFree')} onPress={() => router.push('/')} />
              ) : !me.user ? (
                <Btn title={t('pages.signUpToStart')} onPress={() => router.push('/')} />
              ) : (
                <View style={{ gap: 8 }}>
                  {(['Month', 'Year'] as const).map((per) => {
                    const k = `${p.key}${per}` as PayKey;
                    if (!canPay(k)) return null;
                    const price = p.key === 'plus' ? PLUS[per === 'Month' ? 'month' : 'year'] : PRICES[per === 'Month' ? 'month' : 'year'];
                    return <Btn key={k} kind={per === 'Month' ? 'primary' : 'ghost'} color={per === 'Year' ? ink : undefined}
                      title={t(per === 'Month' ? 'pages.buyMonth' : 'pages.buyYear', { price })} onPress={() => buy(k)} />;
                  })}
                </View>
              ))}
              <View style={{ gap: 10 }}>
                {p.perks.map((k) => (
                  <View key={k} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                    <T variant="bold" style={{ color: dark ? c.accent : c.hero }}>✓</T>
                    <T style={{ flex: 1, color: ink }}>{t(`pages.perk.${k}`)}</T>
                  </View>
                ))}
              </View>
            </View>
          );
        })}
      </View>
      <T variant="small" style={{ color: c.mute }}>{t(paying ? 'pages.payNote' : 'pages.soon')}</T>
      <View style={{ backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.line, padding: 18, gap: 10 }}>
        <T variant="bold">{t('pages.passT')}</T>
        <T variant="small" style={{ color: c.mute }}>{t('pages.passB', { pass: PRICES.pass })}</T>
        <Btn kind="ghost" title={t(me.user ? 'pages.passGo' : 'pages.signUpToStart')} onPress={() => router.push('/')} style={{ alignSelf: 'flex-start' }} />
      </View>
      <Btn kind="ghost" title={t('pages.seeFeatures')} onPress={() => router.push('/features')} style={{ alignSelf: 'flex-start' }} />
    </Shell>
  );
}

/** Founding member pre-sale: a year of Premium at a launch price, paid through a Stripe Payment Link. */
export function FoundingPage() {
  const { t } = useTranslation();
  const c = useColors();
  const me = useMyPlan();
  return (
    <Shell title={t('support.foundT')} sub={t('support.foundSub', { price: FOUNDING.price, normal: FOUNDING.normal, spots: FOUNDING.spots })}>
      <View style={{ backgroundColor: c.card, borderRadius: 20, borderWidth: 1, borderColor: c.line, padding: 20, gap: 12, maxWidth: 560 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
          <Text style={{ fontFamily: fonts.display, fontSize: 40, color: c.ink }}>{FOUNDING.price}</Text>
          <T style={{ color: c.mute, textDecorationLine: 'line-through' }}>{FOUNDING.normal}</T>
          <T style={{ color: c.mute }}>{t('support.firstYear')}</T>
        </View>
        {(['f1', 'f2', 'f3', 'f4'] as const).map((k) => <T key={k}>✓ {t(`support.${k}`)}</T>)}
        <T variant="small" style={{ color: c.mute, lineHeight: 20 }}>{t('support.howWorks')}</T>
        {canFound()
          ? <Btn title={t('support.foundGo', { price: FOUNDING.price })} onPress={() => Linking.openURL(payUrl(FOUNDING_URL, me.user))} style={{ alignSelf: 'flex-start' }} />
          : <T variant="bold">{t('support.foundSoon')}</T>}
      </View>
    </Shell>
  );
}
