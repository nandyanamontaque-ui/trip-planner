import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, useWindowDimensions, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { APP_NAME } from '@/lib/config';
import { useColors } from '@/lib/theme';

import { LangSwitch } from './lang-switch';
import { LegalLinks } from './legal-page';
import { Btn, Hero, Mark, Screen, T } from './ui';
import { TabGlyph } from './tab-icons';

type Mode = 'solo' | 'crew';

/** What first-time visitors see: what Sendera is, in a few seconds, then a way in. Works for solo trips and group trips. */
export function Welcome({ onStart, onSignIn }: { onStart: () => void; onSignIn: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const wide = useWindowDimensions().width >= 820;
  const [mode, setMode] = useState<Mode>('solo');
  const reduce = useReducedMotion();

  return (
    <Screen header={
      <Hero>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Mark size={36} />
            <Text style={{ color: c.heroInk, fontFamily: fonts.wordmark, fontSize: 26, lineHeight: 32 }}>{APP_NAME}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {wide && <Btn kind="quiet" small title={t('pages.features')} color={c.heroInk} onPress={() => router.push('/features')} />}
            {wide && <Btn kind="quiet" small title={t('pages.pricing')} color={c.heroInk} onPress={() => router.push('/pricing')} />}
            <Btn kind="quiet" small title={t('welcome.signIn')} color={c.heroInk} onPress={onSignIn} />
            <LangSwitch />
          </View>
        </View>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 40 : 26, alignItems: wide ? 'center' : 'stretch', marginTop: wide ? 56 : 34, marginBottom: 30 }}>
          <View style={{ flex: wide ? 1.15 : undefined, gap: 16 }}>
            <Text accessibilityRole="header" style={{ color: c.heroInk, fontFamily: fonts.display, fontSize: wide ? 52 : 36, lineHeight: wide ? 58 : 42 }}>
              {t('welcome.title')}
            </Text>
            <T style={{ color: c.heroMute, fontSize: wide ? 19 : 17, lineHeight: wide ? 29 : 26 }}>{t('welcome.sub')}</T>
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 6 }}>
              <Btn title={t('welcome.start')} onPress={onStart} />
              <Btn kind="ghost" title={t('welcome.haveAccount')} color={c.heroInk} onPress={onSignIn} style={{ borderColor: 'rgba(250,246,238,0.35)' }} />
            </View>
            <T variant="small" style={{ color: c.heroMute }}>{t('welcome.free')}</T>
          </View>
          <View style={{ flex: wide ? 1 : undefined, gap: 12 }}>
            <ModeSwitch mode={mode} onChange={setMode} />
            <Postcard mode={mode} reduce={reduce} />
          </View>
        </View>
      </Hero>
    }>
      <View style={{ gap: wide ? 34 : 26, marginTop: 8 }}>
        <MoneySpotlight wide={wide} />
        <Row wide={wide} title={t('welcome.routeT')} body={t('welcome.routeB')}><RouteDemo /></Row>
        <Row wide={wide} flip title={t('welcome.daysT')} body={t('welcome.daysB')}><DayDemo /></Row>
        <Row wide={wide} title={mode === 'solo' ? t('welcome.ideasSoloT') : t('welcome.ideasT')} body={mode === 'solo' ? t('welcome.ideasSoloB') : t('welcome.ideasB')}><IdeaDemo mode={mode} /></Row>
        <Row wide={wide} flip title={t('welcome.aiT')} body={t('welcome.aiB')}><AiDemo /></Row>
        <Row wide={wide} title={t('welcome.bookT')} body={t('welcome.bookB')}><BookingDemo /></Row>
        <Row wide={wide} flip title={t('welcome.recapT')} body={t('welcome.recapB')}><RecapDemo /></Row>

        <View style={{ gap: 14 }}>
          <T variant="h2">{t('welcome.moreT')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {(['receipt', 'comfort', 'caption', 'pace', 'weather', 'packList', 'docs', 'tips', 'status'] as const).map((k) => (
              <View key={k} style={{ flexBasis: wide ? '31%' : '100%', flexGrow: wide ? 0 : 1, backgroundColor: c.card, borderRadius: 14, borderWidth: 1, borderColor: c.line, padding: 14, gap: 4 }}>
                <T variant="bold">{t(`pages.f.${k}`)}</T>
                <T variant="small" style={{ color: c.mute, lineHeight: 20 }}>{t(`pages.f.${k}Sub`)}</T>
              </View>
            ))}
          </View>
        </View>

        <View style={{ backgroundColor: c.hero, borderRadius: 20, padding: wide ? 32 : 22, gap: 12, alignItems: 'flex-start', marginTop: 8 }}>
          <Text style={{ color: c.heroInk, fontFamily: fonts.display, fontSize: 28, lineHeight: 34 }}>{t('welcome.endT')}</Text>
          <T style={{ color: c.heroMute }}>{t('welcome.endB')}</T>
          <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
            <Btn title={t('welcome.start')} onPress={onStart} />
            <Btn kind="ghost" title={t('pages.seeFeatures')} color={c.heroInk} onPress={() => router.push('/features')} style={{ borderColor: 'rgba(250,246,238,0.35)' }} />
            <Btn kind="ghost" title={t('pages.seePricing')} color={c.heroInk} onPress={() => router.push('/pricing')} style={{ borderColor: 'rgba(250,246,238,0.35)' }} />
          </View>
        </View>
      </View>
      <LegalLinks />
    </Screen>
  );
}

function useReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => { if (live) setReduce(v); }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => { live = false; sub.remove(); };
  }, []);
  return reduce;
}

function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const opts: { key: Mode; label: string }[] = [{ key: 'solo', label: t('welcome.solo') }, { key: 'crew', label: t('welcome.crew') }];
  return (
    <View style={{ gap: 8 }}>
      <T variant="small" style={{ color: c.heroMute }}>{t('welcome.how')}</T>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: 'rgba(250,246,238,0.12)', borderRadius: 999, padding: 4, gap: 4 }}>
        {opts.map((o) => {
          const on = o.key === mode;
          return (
            <Pressable key={o.key} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(o.key)}
              style={({ pressed }) => ({ backgroundColor: on ? c.accent : 'transparent', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 9, opacity: pressed ? 0.8 : 1 })}>
              <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: on ? c.accentInk : c.heroInk }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const TRIPS = [
  { key: 'co', flag: '🇨🇴', stops: ['Medellín', 'Jericó', 'Cartagena'] },
  { key: 'jp', flag: '🇯🇵', stops: ['Tokyo', 'Kyoto', 'Osaka'] },
  { key: 'pt', flag: '🇵🇹', stops: ['Lisboa', 'Sintra', 'Porto'] },
  { key: 'mx', flag: '🇲🇽', stops: ['CDMX', 'Oaxaca', 'Tulum'] },
  { key: 'it', flag: '🇮🇹', stops: ['Roma', 'Firenze', 'Amalfi'] },
  { key: 'th', flag: '🇹🇭', stops: ['Bangkok', 'Chiang Mai', 'Krabi'] },
  { key: 'ma', flag: '🇲🇦', stops: ['Marrakech', 'Sahara', 'Fes'] },
  { key: 'pr', flag: '🇵🇷', stops: ['San Juan', 'El Yunque', 'Vieques'] },
] as const;

/** Who you owe on each postcard, so every country shows a different payback. */
const PAYS = [
  { who: 'Paige', amt: '$42.50', app: 'venmo' }, { who: 'Kenji', amt: '$61.20', app: 'cashapp' },
  { who: 'Sofia', amt: '$27.80', app: 'zelle' }, { who: 'Mateo', amt: '$19.40', app: 'paypal' },
  { who: 'Giulia', amt: '$55.00', app: 'venmo' }, { who: 'Nok', amt: '$33.75', app: 'cashapp' },
  { who: 'Amine', amt: '$48.10', app: 'applecash' }, { who: 'Luis', amt: '$24.60', app: 'venmo' },
] as const;
type PayApp = (typeof PAYS)[number]['app'] | 'applecash';
const APP_BADGE: Record<PayApp, { bg: string; glyph: string }> = {
  venmo: { bg: '#3D95CE', glyph: 'V' }, cashapp: { bg: '#00C244', glyph: '$' },
  zelle: { bg: '#6D1ED4', glyph: 'Z' }, paypal: { bg: '#003087', glyph: 'P' }, applecash: { bg: '#111111', glyph: 'A' },
};

/** A small badge in the payment app's color, so the payback line reads at a glance. */
function AppBadge({ app, size = 28 }: { app: PayApp; size?: number }) {
  const b = APP_BADGE[app];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: b.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontFamily: fonts.bodyBold, fontSize: size * 0.57, lineHeight: size * 0.72 }}>{b.glyph}</Text>
    </View>
  );
}

/** The one moving piece: a trip card whose route draws itself, then flips to the next destination. */
function Postcard({ mode, reduce }: { mode: Mode; reduce: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const [i, setI] = useState(0);
  const [anims] = useState(() => [0, 1, 2, 3, 4].map(() => new Animated.Value(1)));
  const trip = TRIPS[i];
  const pay = PAYS[i % PAYS.length];
  const colors = [c.sun, c.sage, c.navy];

  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setI((n) => (n + 1) % TRIPS.length), 4200);
    return () => clearInterval(id);
  }, [reduce]);

  useEffect(() => {
    if (reduce) { anims.forEach((a) => a.setValue(1)); return; }
    anims.forEach((a) => a.setValue(0));
    const run = Animated.stagger(170, anims.map((a, k) => Animated.timing(a, {
      toValue: 1, duration: k % 2 ? 320 : 420, useNativeDriver: false,
      easing: k % 2 ? Easing.inOut(Easing.quad) : Easing.out(Easing.back(2)),
    })));
    run.start();
    return () => run.stop();
  }, [i, mode, reduce, anims]);

  return (
    <View aria-hidden style={{ backgroundColor: c.card, borderRadius: 22, padding: 18, gap: 16,
      shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.ink }}>{trip.flag} {t(`welcome.pc.${trip.key}.name`)}</Text>
        <View style={{ backgroundColor: mode === 'solo' ? c.soft : c.accent, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
          <T variant="label" style={{ color: mode === 'solo' ? c.ink : c.accentInk }}>{mode === 'solo' ? t('welcome.soloTag') : t('welcome.crewTag')}</T>
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {trip.stops.map((s, k) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', flex: k < 2 ? 1 : undefined }}>
              <Animated.View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: colors[k], borderWidth: 3, borderColor: c.card,
                opacity: anims[k * 2], transform: [{ translateY: anims[k * 2].interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }, { scale: anims[k * 2].interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }} />
              {k < 2 && (
                <View style={{ flex: 1, height: 3, marginHorizontal: 4, overflow: 'hidden' }}>
                  <Animated.View style={{ height: 3, width: anims[k * 2 + 1].interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
                    borderTopWidth: 3, borderStyle: 'dotted', borderColor: colors[k] }} />
                </View>
              )}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {trip.stops.map((s) => <T key={s} variant="bold" style={{ fontSize: 14 }}>{s}</T>)}
        </View>
      </View>

      {mode === 'solo' ? (
        <View style={{ gap: 8 }}>
          <Line icon="⭐" text={t(`welcome.pc.${trip.key}.wish`)} sub={t('welcome.pcWish')} />
          <Line icon={<TabGlyph name="spark" color={c.ink} accent={c.accent} size={20} />} text={t(`welcome.pc.${trip.key}.ai`)} sub={t('welcome.pcAi')} />
        </View>
      ) : (
        <View style={{ gap: 8 }}>
          <Line icon="👍" text={t(`welcome.pc.${trip.key}.vote`)} sub={t('welcome.pcVotes', { count: 4 })} />
          <Line icon={<AppBadge app={pay.app} />} text={`${t('welcome.youOweName', { name: pay.who })} ${pay.amt}`}
            sub={t('welcome.pcSettle', { name: pay.who, app: t(`money.method.${pay.app}`) })} />
        </View>
      )}
    </View>
  );
}

function Line({ icon, text, sub }: { icon: ReactNode; text: string; sub: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.soft, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }}>
      {typeof icon === 'string' ? <Text style={{ fontSize: 18 }}>{icon}</Text> : icon}
      <View style={{ flex: 1 }}>
        <T variant="bold" numberOfLines={1}>{text}</T>
        <T variant="small" style={{ color: c.mute }}>{sub}</T>
      </View>
    </View>
  );
}

function Row({ title, body, children, wide, flip }: { title: string; body: string; children: ReactNode; wide: boolean; flip?: boolean }) {
  const text = (
    <View style={{ flex: wide ? 1 : undefined, gap: 8, justifyContent: 'center', minWidth: 0 }}>
      <T variant="h2">{title}</T>
      <T style={{ lineHeight: 24 }}>{body}</T>
    </View>
  );
  const demo = <View style={{ flex: wide ? 1 : undefined, minWidth: 0 }}>{children}</View>;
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

function DayDemo() {
  const { t } = useTranslation();
  const c = useColors();
  const spots = [
    { name: 'Comuna 13', kind: t('welcome.daySight'), rating: '4.8' },
    { name: 'Carmen', kind: t('welcome.dayFood'), rating: '4.7' },
  ];
  return (
    <Panel>
      <T variant="small" style={{ color: c.mute }}>{t('welcome.dayHead')}</T>
      {spots.map((s, i) => (
        <View key={s.name} style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.soft, borderRadius: 12, padding: 12 }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.sun, alignItems: 'center', justifyContent: 'center' }}>
              <T variant="label" style={{ color: c.sunInk }}>{i + 1}</T>
            </View>
            <View style={{ flex: 1 }}>
              <T variant="bold">{s.name}</T>
              <T variant="small" style={{ color: c.mute }}>{s.kind}  ★ {s.rating}</T>
            </View>
          </View>
          {i === 0 && <T variant="small" style={{ color: c.mute, marginLeft: 12 }}>{t('welcome.dayGap')}</T>}
        </View>
      ))}
    </Panel>
  );
}

function IdeaDemo({ mode }: { mode: Mode }) {
  const { t } = useTranslation();
  const c = useColors();
  const ideas = mode === 'solo'
    ? [{ name: t('welcome.idea1'), sub: `⭐ ${t('welcome.must')}`, right: '⭐' }, { name: t('welcome.idea2'), sub: t('welcome.saved'), right: '☆' }]
    : [{ name: t('welcome.idea1'), sub: `${t('welcome.ideaBy', { name: 'Paige' })}, ⭐ ${t('welcome.must')}`, right: '👍 4' }, { name: t('welcome.idea2'), sub: t('welcome.ideaBy', { name: 'Jasmine' }), right: '👍 3' }];
  return (
    <Panel>
      {ideas.map((x) => (
        <View key={x.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.soft, borderRadius: 12, padding: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="bold">{x.name}</T>
            <T variant="small" style={{ color: c.mute }}>{x.sub}</T>
          </View>
          <View style={{ backgroundColor: c.accent, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
            <T variant="label" style={{ color: c.accentInk }}>{x.right}</T>
          </View>
        </View>
      ))}
    </Panel>
  );
}

function AiDemo() {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <Panel>
      <View style={{ alignSelf: 'flex-end', backgroundColor: c.hero, borderRadius: 14, borderBottomRightRadius: 4, paddingHorizontal: 12, paddingVertical: 8, maxWidth: '85%' }}>
        <T style={{ color: c.heroInk }}>{t('welcome.aiQ')}</T>
      </View>
      <View style={{ alignSelf: 'flex-start', backgroundColor: c.soft, borderRadius: 14, borderBottomLeftRadius: 4, padding: 12, gap: 8, maxWidth: '92%' }}>
        <T>{t('welcome.aiA')}</T>
        <T variant="bold">Medellín → Jericó → Cartagena</T>
        <View style={{ alignSelf: 'flex-start', backgroundColor: c.accent, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6 }}>
          <T variant="label" style={{ color: c.accentInk }}>{t('ai.useOrder')}</T>
        </View>
      </View>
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

/** The headline feature: splitting costs with friends. Big, on its own band, right after the hero. */
function MoneySpotlight({ wide }: { wide: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const steps = [t('welcome.split1'), t('welcome.split2'), t('welcome.split3')];
  return (
    <View style={{ backgroundColor: c.accent, borderRadius: 24, padding: wide ? 32 : 20, gap: 20, flexDirection: wide ? 'row' : 'column', alignItems: wide ? 'center' : 'stretch' }}>
      <View style={{ flex: wide ? 1 : undefined, gap: 10 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: wide ? 34 : 28, lineHeight: wide ? 40 : 34, color: c.accentInk }}>{t('welcome.moneyT')}</Text>
        <T style={{ color: c.accentInk, lineHeight: 24 }}>{t('welcome.moneyB')}</T>
        <View style={{ gap: 8, marginTop: 4 }}>
          {steps.map((x, i) => (
            <View key={x} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.hero, alignItems: 'center', justifyContent: 'center' }}>
                <T variant="label" style={{ color: c.heroInk }}>{i + 1}</T>
              </View>
              <T style={{ flex: 1, color: c.accentInk }}>{x}</T>
            </View>
          ))}
        </View>
        <T variant="small" style={{ color: c.accentInk, opacity: 0.8, marginTop: 4 }}>{t('welcome.moneySolo')}</T>
      </View>
      <View style={{ flex: wide ? 1 : undefined, minWidth: 0 }}><MoneyDemo mode="crew" /></View>
    </View>
  );
}

function MoneyDemo({ mode }: { mode: Mode }) {
  const { t } = useTranslation();
  const c = useColors();
  if (mode === 'solo') {
    return (
      <Panel>
        <T variant="small" style={{ color: c.mute }}>{t('welcome.spent')}</T>
        <Text style={{ fontFamily: fonts.display, fontSize: 30, color: c.ink }}>$684.20</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.soft, borderRadius: 12, padding: 12 }}>
          <T style={{ flex: 1 }}>💱 50.000 COP</T>
          <T variant="bold">≈ $12.40</T>
        </View>
      </Panel>
    );
  }
  const rows = [{ who: 'Paige', amt: '$42.50', app: 'venmo' }, { who: 'Jasmine', amt: '$18.00', app: 'cashapp' }, { who: 'Marco', amt: '$27.30', app: 'applecash' }] as const;
  return (
    <Panel>
      <T variant="small" style={{ color: c.mute }}>{t('welcome.paidLine')}</T>
      {rows.map((r) => (
        <View key={r.who} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T style={{ flex: 1 }}>{t('welcome.owesYou', { name: r.who })}</T>
          <T variant="bold">{r.amt}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: c.hero, borderRadius: 10, paddingLeft: 4, paddingRight: 10, paddingVertical: 4 }}>
            <AppBadge app={r.app} size={22} />
            <T variant="label" style={{ color: c.heroInk }}>{t(`money.method.${r.app}`)}</T>
          </View>
        </View>
      ))}
    </Panel>
  );
}

function RecapDemo() {
  const { t } = useTranslation();
  const c = useColors();
  return (
    <View aria-hidden style={{ backgroundColor: c.navy, borderRadius: 18, padding: 20, gap: 6, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', right: -40, top: -40, width: 130, height: 130, borderRadius: 65, backgroundColor: c.sun, opacity: 0.9 }} />
      <T variant="small" style={{ color: '#c9d6e2' }}>{t('welcome.recapCovered')}</T>
      <Text style={{ fontFamily: fonts.display, fontSize: 40, lineHeight: 46, color: '#faf6ee' }}>1,284 km</Text>
      <T style={{ color: '#faf6ee' }}>{t('welcome.recapLine')}</T>
    </View>
  );
}
