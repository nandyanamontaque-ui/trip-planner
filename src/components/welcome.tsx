import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, useWindowDimensions, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { APP_NAME } from '@/lib/config';
import { useColors } from '@/lib/theme';

import { LangSwitch } from './lang-switch';
import { LegalLinks } from './legal-page';
import { Btn, Hero, Mark, Screen, T } from './ui';

/** What first-time visitors see: what Sendera is, in a few seconds, then a way in. */
export function Welcome({ onStart, onSignIn }: { onStart: () => void; onSignIn: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const wide = useWindowDimensions().width >= 760;

  return (
    <Screen header={
      <Hero>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Mark size={36} />
            <Text style={{ color: c.heroInk, fontFamily: fonts.wordmark, fontSize: 26, lineHeight: 32 }}>{APP_NAME}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Btn kind="quiet" small title={t('welcome.signIn')} color={c.heroInk} onPress={onSignIn} />
            <LangSwitch />
          </View>
        </View>
        <View style={{ marginTop: wide ? 64 : 40, marginBottom: 30, maxWidth: 640, gap: 16 }}>
          <Text accessibilityRole="header" style={{ color: c.heroInk, fontFamily: fonts.display, fontSize: wide ? 54 : 38, lineHeight: wide ? 60 : 44 }}>
            {t('welcome.title')}
          </Text>
          <T style={{ color: c.heroMute, fontSize: wide ? 20 : 17, lineHeight: wide ? 30 : 26 }}>{t('welcome.sub')}</T>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
            <Btn title={t('welcome.start')} onPress={onStart} />
            <Btn kind="ghost" title={t('welcome.haveAccount')} color={c.heroInk} onPress={onSignIn} style={{ borderColor: 'rgba(250,246,238,0.35)' }} />
          </View>
          <T variant="small" style={{ color: c.heroMute }}>{t('welcome.free')}</T>
        </View>
      </Hero>
    }>
      <View style={{ gap: wide ? 28 : 22, marginTop: 8 }}>
        <Row wide={wide} title={t('welcome.routeT')} body={t('welcome.routeB')}><RouteDemo /></Row>
        <Row wide={wide} flip title={t('welcome.ideasT')} body={t('welcome.ideasB')}><IdeaDemo /></Row>
        <Row wide={wide} title={t('welcome.bookT')} body={t('welcome.bookB')}><BookingDemo /></Row>
        <Row wide={wide} flip title={t('welcome.moneyT')} body={t('welcome.moneyB')}><MoneyDemo /></Row>

        <View style={{ backgroundColor: c.hero, borderRadius: 20, padding: wide ? 32 : 22, gap: 12, alignItems: 'flex-start', marginTop: 8 }}>
          <Text style={{ color: c.heroInk, fontFamily: fonts.display, fontSize: 28, lineHeight: 34 }}>{t('welcome.endT')}</Text>
          <T style={{ color: c.heroMute }}>{t('welcome.endB')}</T>
          <Btn title={t('welcome.start')} onPress={onStart} style={{ marginTop: 4 }} />
        </View>
      </View>
      <LegalLinks />
    </Screen>
  );
}

function Row({ title, body, children, wide, flip }: { title: string; body: string; children: ReactNode; wide: boolean; flip?: boolean }) {
  const text = (
    <View style={{ flex: 1, gap: 8, justifyContent: 'center', minWidth: 0 }}>
      <T variant="h2">{title}</T>
      <T style={{ lineHeight: 24 }}>{body}</T>
    </View>
  );
  const demo = <View style={{ flex: 1, minWidth: 0 }}>{children}</View>;
  return (
    <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 36 : 14, alignItems: wide ? 'center' : 'stretch' }}>
      {wide && flip ? <>{demo}{text}</> : <>{text}{demo}</>}
    </View>
  );
}

/** Small, real-looking pieces of the app, so people see what they'll get. Not interactive. */
function Panel({ children }: { children: ReactNode }) {
  const c = useColors();
  return <View aria-hidden style={{ backgroundColor: c.card, borderRadius: 18, borderWidth: 1, borderColor: c.line, padding: 16, gap: 10 }}>{children}</View>;
}

function RouteDemo() {
  const { t } = useTranslation();
  const c = useColors();
  const stops = [
    { flag: '🇨🇴', name: 'Medellín', n: 3, color: c.sun },
    { flag: '🇨🇴', name: 'Jericó', n: 2, color: c.sage },
    { flag: '🇨🇴', name: 'Cartagena', n: 4, color: c.navy },
  ];
  return (
    <Panel>
      {stops.map((s, i) => (
        <View key={s.name} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: s.color }} />
            <T variant="bold" style={{ flex: 1 }}>{s.flag} {s.name}</T>
            <T variant="small" style={{ color: c.mute }}>{t('welcome.nights', { count: s.n })}</T>
          </View>
          {i < stops.length - 1 && (
            <T variant="small" style={{ color: c.mute, marginLeft: 22 }}>{i === 0 ? t('welcome.demoBus') : t('welcome.demoFlight')}</T>
          )}
        </View>
      ))}
    </Panel>
  );
}

function IdeaDemo() {
  const { t } = useTranslation();
  const c = useColors();
  const ideas = [
    { name: t('welcome.idea1'), who: 'Paige', votes: 4, must: true },
    { name: t('welcome.idea2'), who: 'Jasmine', votes: 3, must: false },
  ];
  return (
    <Panel>
      {ideas.map((x) => (
        <View key={x.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.soft, borderRadius: 12, padding: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="bold">{x.name}</T>
            <T variant="small" style={{ color: c.mute }}>{t('welcome.ideaBy', { name: x.who })}{x.must ? ` · ⭐ ${t('welcome.must')}` : ''}</T>
          </View>
          <View style={{ backgroundColor: c.accent, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
            <T variant="label" style={{ color: c.accentInk }}>👍 {x.votes}</T>
          </View>
        </View>
      ))}
    </Panel>
  );
}

function BookingDemo() {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <Panel>
      <T variant="small" style={{ color: c.mute }}>📬 {t('welcome.forward')}</T>
      <View style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: c.sun, borderRadius: 12, padding: 12, gap: 4 }}>
        <T variant="bold">✈️ Avianca AV 31</T>
        <T style={{ fontFamily: fonts.bodyBold }}>Miami (MIA) → Medellín (MDE)</T>
        <T variant="small" style={{ color: c.mute }}>{t('welcome.flightWhen')}</T>
      </View>
    </Panel>
  );
}

function MoneyDemo() {
  const { t } = useTranslation();
  const c = useColors();
  const rows = [
    { who: 'Paige', amt: '$42.50', you: true },
    { who: 'Jasmine', amt: '$18.00', you: true },
  ];
  return (
    <Panel>
      <T variant="small" style={{ color: c.mute }}>{t('welcome.paidLine')}</T>
      {rows.map((r) => (
        <View key={r.who} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T style={{ flex: 1 }}>{t('welcome.owesYou', { name: r.who })}</T>
          <T variant="bold">{r.amt}</T>
          <View style={{ backgroundColor: c.hero, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
            <T variant="label" style={{ color: c.heroInk }}>Venmo</T>
          </View>
        </View>
      ))}
    </Panel>
  );
}
