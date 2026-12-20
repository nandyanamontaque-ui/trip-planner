import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Avatar } from '@/components/avatar';
import { Loading, Mark, T } from '@/components/ui';
import { fonts } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { fmtDate, legRanges, nightsBetween, parseDay, today } from '@/lib/dates';
import { flagFor, legFlag } from '@/lib/flags';
import { km } from '@/lib/geo';
import { balances, catIcon, fmtMoney, isCustomCat, settlePlan, type CatKey } from '@/lib/money';
import { legColor } from '@/lib/stop-colors';
import { useColors } from '@/lib/theme';
import { useTrip, type TripData } from '@/lib/trip-data';

export default function RecapScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, ready } = useAuth();
  useEffect(() => { if (ready && !session) router.replace('/'); }, [ready, session]);
  if (!ready || !session || !id) return <Loading />;
  return <Recap id={id} />;
}

type Slide = { key: string; bg: string; fg: string; sub: string; body: ReactNode };

/** Everything the recap says, worked out from the trip itself. */
function useStats(d: TripData | null, lang: string) {
  return useMemo(() => {
    if (!d) return null;
    const legs = d.legs;
    let dist = 0;
    for (let i = 0; i < legs.length - 1; i++) {
      const a = legs[i], b = legs[i + 1];
      if (a.lat != null && a.lon != null && b.lat != null && b.lon != null) dist += km(a.lat, a.lon, b.lat, b.lon);
    }
    const countries = [...new Map(legs.filter((l) => l.country).map((l) => [l.country_code ?? l.country, l])).values()];
    const places = new Set(legs.map((l) => l.name)).size;
    const longest = [...legs].sort((a, b) => b.nights - a.nights)[0] ?? null;
    const r = legRanges(d.trip.start_date, legs.map((l) => l.nights));
    const perDay = new Map<number, number>();
    d.places.forEach((p) => {
      const i = legs.findIndex((l) => l.id === p.leg_id);
      if (i < 0 || p.day_index == null || p.day_index >= legs[i].nights) return;
      const k = r[i].firstDay + p.day_index;
      perDay.set(k, (perDay.get(k) ?? 0) + 1);
    });
    const busiest = [...perDay.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
    const votesOf = (ideaId: string) => d.votes.filter((v) => v.idea_id === ideaId).length;
    const planned = d.ideas.filter((i) => i.place_id);
    const topIdea = [...d.ideas].sort((a, b) => votesOf(b.id) - votesOf(a.id))[0] ?? null;
    const name = (uid: string) => d.members.find((m) => m.user_id === uid)?.profiles?.display_name || '?';
    const count = (ids: string[]) => {
      const m = new Map<string, number>(); ids.forEach((x) => m.set(x, (m.get(x) ?? 0) + 1));
      const top = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
      return top ? { id: top[0], name: name(top[0]), n: top[1] } : null;
    };
    const ideaPerson = count(d.ideas.map((i) => i.created_by));
    const voter = count(d.votes.map((v) => v.user_id));
    const mustUsers = new Set(d.votes.filter((v) => v.must).map((v) => v.user_id));
    const fairAll = mustUsers.size > 0 && [...mustUsers].every((u) => d.votes.some((v) => v.user_id === u && v.must && d.ideas.find((i) => i.id === v.idea_id)?.place_id));
    const cur = d.trip.currency ?? 'USD';
    const inTrip = (e: { amount: number; rate: number }) => e.amount * (e.rate || 1);
    const total = d.expenses.reduce((s, e) => s + inTrip(e), 0);
    const byCat = new Map<CatKey, number>();
    d.expenses.forEach((e) => byCat.set(e.category, (byCat.get(e.category) ?? 0) + inTrip(e)));
    const topCat = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
    const biggest = [...d.expenses].sort((a, b) => inTrip(b) - inTrip(a))[0] ?? null;
    const payer = count(d.expenses.map((e) => e.paid_by));
    const open = settlePlan(balances(d.expenses, d.shares, d.settlements, cur), cur).length;
    const nights = d.trip.end_date ? nightsBetween(d.trip.start_date, d.trip.end_date) : legs.reduce((s, l) => s + l.nights, 0);
    const end = d.trip.end_date ?? d.trip.start_date;
    return {
      dist, countries, places, longest, busiest, start: parseDay(d.trip.start_date), planned: planned.length, topIdea, topIdeaVotes: topIdea ? votesOf(topIdea.id) : 0,
      ideaPerson, voter, fairAll, mustUsers: mustUsers.size, cur, total, topCat, biggest, biggestAmt: biggest ? inTrip(biggest) : 0, payer, open, nights,
      over: end < today(), fmt: (n: number) => fmtMoney(n, cur, lang),
    };
  }, [d, lang]);
}

function Recap({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const { data: d } = useTrip(id);
  const s = useStats(d, i18n.language);
  const [i, setI] = useState(0);
  const { width, height } = useWindowDimensions();
  const [shared, setShared] = useState(false);
  const [storySaved, setStorySaved] = useState(false);
  if (!d || !s) return <Loading />;

  const big = (text: string, color: string, size = 44) => (
    <T style={{ fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.08, color }}>{text}</T>
  );
  const line = (text: string, color: string) => <T style={{ fontSize: 18, lineHeight: 26, color }}>{text}</T>;
  const nf = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 0 });
  const day = (k: number) => fmtDate(new Date(s.start.getTime() + k * 86400000), i18n.language);
  const crew = d.members.length > 1;

  const slides: Slide[] = [];
  slides.push({
    key: 'cover', bg: c.hero, fg: c.heroInk, sub: c.heroMute,
    body: <>
      <Mark size={56} />
      <View style={{ height: 28 }} />
      {big(d.trip.name, c.heroInk, 46)}
      {line(d.trip.dates_set === false ? t('trips.nights', { count: s.nights }) : `${fmtDate(s.start, i18n.language, { month: 'long', day: 'numeric', year: 'numeric' })} · ${t('trips.nights', { count: s.nights })}`, c.heroMute)}
      <View style={{ height: 24 }} />
      {line(s.over ? t('recap.coverOver') : t('recap.coverPreview'), c.heroInk)}
    </>,
  });
  if (d.legs.length > 1 && s.dist >= 1) {
    slides.push({
      key: 'distance', bg: c.navy, fg: '#faf6ee', sub: '#b8c6d4',
      body: <>
        {line(s.over ? t('recap.covered') : t('recap.willCover'), '#b8c6d4')}
        {big(`${nf.format(Math.round(s.dist))} km`, '#f5df8a', 64)}
        {line(t('recap.across', { stops: d.legs.length, count: Math.max(1, s.countries.length), countries: Math.max(1, s.countries.length) }), '#faf6ee')}
        <T style={{ fontSize: 40, marginTop: 18, letterSpacing: 4 }}>{s.countries.map((l) => legFlag(l) || flagFor(l.country_code)).join(' ')}</T>
        {s.dist > 0 && line(t('recap.crow', { pct: Math.max(1, Math.round((s.dist / 40075) * 100)) }), '#b8c6d4')}
      </>,
    });
    slides.push({
      key: 'route', bg: c.accent, fg: c.accentInk, sub: '#5c5a3a',
      body: <>
        {line(t('recap.route'), '#5c5a3a')}
        <View style={{ gap: 12, marginTop: 10 }}>
          {d.legs.map((l, k) => (
            <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: legColor(d.legs, l.id) ?? c.hero, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fffdf8' }}>
                <T style={{ color: '#fff', fontFamily: fonts.bodyBold, fontSize: 13 }}>{k + 1}</T>
              </View>
              <T style={{ fontFamily: fonts.display, fontSize: 24, color: c.accentInk, flex: 1 }} numberOfLines={1}>{l.name} {legFlag(l)}</T>
              <T style={{ fontSize: 15, color: '#5c5a3a' }}>{t('trips.nights', { count: l.nights })}</T>
            </View>
          ))}
        </View>
        {s.longest && <View style={{ marginTop: 20 }}>{line(t('recap.longest', { name: s.longest.name, count: s.longest.nights }), c.accentInk)}</View>}
      </>,
    });
  }
  if (d.places.length > 0 || d.ideas.length > 0) {
    slides.push({
      key: 'plans', bg: c.sun, fg: c.sunInk, sub: '#4a2a1e',
      body: <>
        {big(t('recap.plansBig', { count: d.places.length }), c.sunInk, 52)}
        {d.ideas.length > 0 && line(t('recap.ideasMade', { ideas: d.ideas.length, planned: s.planned }), c.sunInk)}
        {s.busiest && <View style={{ marginTop: 22, padding: 16, borderRadius: 18, backgroundColor: '#ffffff40' }}>
          <T style={{ fontSize: 14, color: '#4a2a1e' }}>{t('recap.busiest')}</T>
          <T style={{ fontFamily: fonts.display, fontSize: 28, color: c.sunInk }}>{t('days.day', { n: s.busiest[0] + 1 })}{d.trip.dates_set === false ? '' : ` · ${day(s.busiest[0])}`}</T>
          <T style={{ fontSize: 16, color: c.sunInk }}>{t('recap.busiestN', { count: s.busiest[1] })}</T>
        </View>}
      </>,
    });
  }
  if (s.topIdea && s.topIdeaVotes > 0) {
    slides.push({
      key: 'top', bg: c.card, fg: c.ink, sub: c.mute,
      body: <>
        {line(crew ? t('recap.topIdeaCrew') : t('recap.topIdeaSolo'), c.mute)}
        {big(`“${s.topIdea.title}”`, c.hero, 40)}
        {crew && line(t('recap.votes', { count: s.topIdeaVotes }), c.ink)}
        {line(s.topIdea.place_id ? t('recap.madeIt') : t('recap.nextTime'), c.mute)}
      </>,
    });
  }
  if (crew) {
    slides.push({
      key: 'crew', bg: c.hero, fg: c.heroInk, sub: c.heroMute,
      body: <>
        {line(t('recap.crew'), c.heroMute)}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 14 }}>
          {d.members.map((m) => <Avatar key={m.user_id} id={m.user_id} name={m.profiles?.display_name || '?'} size={52} ring={c.heroInk} />)}
        </View>
        <View style={{ gap: 14 }}>
          {s.ideaPerson && award('💡', t('recap.ideaPerson'), t('recap.ideaPersonN', { name: s.ideaPerson.name, count: s.ideaPerson.n }))}
          {s.voter && award('🗳️', t('recap.voter'), t('recap.voterN', { name: s.voter.name, count: s.voter.n }))}
          {s.payer && award('💳', t('recap.payer'), t('recap.payerN', { name: s.payer.name, count: s.payer.n }))}
          {s.mustUsers > 0 && award('🤝', t('recap.fair'), s.fairAll ? t('recap.fairAll') : t('recap.fairSome'))}
        </View>
      </>,
    });
  }
  if (d.expenses.length > 0) {
    slides.push({
      key: 'money', bg: c.navy, fg: '#faf6ee', sub: '#b8c6d4',
      body: <>
        {line(t('recap.spent'), '#b8c6d4')}
        {big(s.fmt(s.total), '#f5df8a', 56)}
        {crew && line(t('recap.each', { amt: s.fmt(s.total / d.members.length) }), '#faf6ee')}
        <View style={{ gap: 12, marginTop: 22 }}>
          {s.topCat && award(catIcon(s.topCat[0]), t('recap.topCat'), `${isCustomCat(s.topCat[0]) ? s.topCat[0].slice(2) : t(`money.cat.${s.topCat[0]}`)} · ${s.fmt(s.topCat[1])}`, '#faf6ee', '#b8c6d4')}
          {s.biggest && award('🏆', t('recap.biggest'), `${s.biggest.title} · ${s.fmt(s.biggestAmt)}`, '#faf6ee', '#b8c6d4')}
          {crew && award(s.open ? '⏳' : '✅', t('recap.settled'), s.open ? t('recap.pending', { count: s.open }) : t('recap.allSquare'), '#faf6ee', '#b8c6d4')}
        </View>
      </>,
    });
  }
  slides.push({
    key: 'end', bg: c.hero, fg: c.heroInk, sub: c.heroMute,
    body: <>
      {big(crew ? t('recap.endCrew') : t('recap.endSolo'), c.heroInk, 44)}
      {line(t('tagline'), c.heroMute)}
      <View style={{ gap: 10, marginTop: 28 }}>
        <Pressable onPress={() => router.push('/brainstorm')} accessibilityRole="link" style={{ backgroundColor: c.accent, borderRadius: 26, paddingVertical: 14, alignItems: 'center' }}>
          <T style={{ fontFamily: fonts.bodyBold, color: c.accentInk, fontSize: 16 }}>{t('recap.next')}</T>
        </Pressable>
        {Platform.OS === 'web' && typeof navigator !== 'undefined' && (
          <Pressable onPress={async () => {
            const saved = await shareStoryImage({
              trip: d.trip.name,
              when: d.trip.dates_set === false ? t('trips.nights', { count: s.nights }) : `${fmtDate(s.start, i18n.language, { month: 'long', day: 'numeric', year: 'numeric' })} · ${t('trips.nights', { count: s.nights })}`,
              route: d.legs.map((l) => l.name).join('  →  '),
              stats: [
                s.dist >= 1 ? `${nf.format(Math.round(s.dist))} km` : null,
                t('recap.across', { stops: d.legs.length, count: Math.max(1, s.countries.length), countries: Math.max(1, s.countries.length) }),
                t('recap.plansBig', { count: d.places.length }),
                d.expenses.length > 0 ? `${t('recap.spent')} ${s.fmt(s.total)}` : null,
              ].filter(Boolean) as string[],
              tagline: t('tagline'),
            });
            if (saved) setStorySaved(true);
          }} accessibilityRole="button" style={{ borderWidth: 1, borderColor: '#ffffff50', borderRadius: 26, paddingVertical: 14, alignItems: 'center' }}>
            <T style={{ fontFamily: fonts.bodyBold, color: c.heroInk, fontSize: 16 }}>{storySaved ? t('recap.storySaved') : t('recap.shareStory')}</T>
          </Pressable>
        )}
        {Platform.OS === 'web' && typeof navigator !== 'undefined' && (
          <Pressable onPress={async () => {
            const text = t('recap.shareText', { trip: d.trip.name, km: nf.format(Math.round(s.dist)), stops: d.legs.length, places: d.places.length });
            try { if ((navigator as any).share) await (navigator as any).share({ text }); else { await navigator.clipboard.writeText(text); setShared(true); } } catch {}
          }} accessibilityRole="button" style={{ borderWidth: 1, borderColor: '#ffffff50', borderRadius: 26, paddingVertical: 14, alignItems: 'center' }}>
            <T style={{ fontFamily: fonts.bodyBold, color: c.heroInk, fontSize: 16 }}>{shared ? t('recap.copied') : t('recap.share')}</T>
          </Pressable>
        )}
      </View>
    </>,
  });

  function award(icon: string, title: string, text: string, fg = c.heroInk, sub = c.heroMute) {
    return (
      <View key={title} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <T style={{ fontSize: 26 }}>{icon}</T>
        <View style={{ flex: 1 }}>
          <T style={{ fontSize: 13, color: sub }}>{title}</T>
          <T style={{ fontSize: 18, fontFamily: fonts.bodyBold, color: fg }}>{text}</T>
        </View>
      </View>
    );
  }

  const n = slides.length;
  const cur = slides[Math.min(i, n - 1)];
  const go = (k: number) => setI(Math.max(0, Math.min(n - 1, k)));
  const w = Math.min(width, 480);
  const h = Math.min(height, 860);

  return (
    <View style={{ flex: 1, backgroundColor: '#11181a', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: w, height: h, backgroundColor: cur.bg, borderRadius: width > 520 ? 24 : 0, overflow: 'hidden' }}>
        <Ridge color={cur.fg} />
        <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 14, paddingTop: 14 }}>
          {slides.map((sl, k) => (
            <View key={sl.key} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: k <= i ? cur.fg : `${cur.fg}33` }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 10 }}>
          <T style={{ color: cur.sub, fontSize: 13, marginRight: 'auto', fontFamily: fonts.bodyBold }}>{s.over ? t('recap.title') : t('recap.preview')}</T>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace(`/trip/${id}`))} accessibilityRole="button" accessibilityLabel={t('ai.close')}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <T style={{ color: cur.fg, fontSize: 22 }}>✕</T>
          </Pressable>
        </View>
        <View style={{ flex: 1, paddingHorizontal: 28, justifyContent: 'center', gap: 8 }}>{cur.body}</View>
        {/* Tap the left third to go back, anywhere else to go on. Buttons on the last slide still work. */}
        {cur.key !== 'end' && <Pressable onPress={() => go(i + 1)} accessibilityRole="button" accessibilityLabel={t('recap.nextSlide')} style={{ position: 'absolute', top: 70, bottom: 0, right: 0, width: '67%' }} />}
        {i > 0 && <Pressable onPress={() => go(i - 1)} accessibilityRole="button" accessibilityLabel={t('recap.prevSlide')} style={{ position: 'absolute', top: 70, bottom: cur.key === 'end' ? 200 : 0, left: 0, width: '33%' }} />}
        <View style={{ position: 'absolute', bottom: 12, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 2 }}>
          {i > 0
            ? <Pressable onPress={() => go(i - 1)} accessibilityRole="button" accessibilityLabel={t('recap.prevSlide')} style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: cur.sub, justifyContent: 'center' }}>
                <T variant="label" style={{ color: cur.fg }}>← {t('recap.prevSlide')}</T>
              </Pressable>
            : <View style={{ width: 80 }} />}
          <T style={{ color: cur.sub, fontSize: 12 }}>{i + 1} / {n}</T>
          {cur.key !== 'end'
            ? <Pressable onPress={() => go(i + 1)} accessibilityRole="button" accessibilityLabel={t('recap.nextSlide')} style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: cur.fg, justifyContent: 'center' }}>
                <T variant="label" style={{ color: cur.bg }}>{t('recap.nextSlide')} →</T>
              </Pressable>
            : <View style={{ width: 80 }} />}
        </View>
      </View>
    </View>
  );
}


/** Web-only 1080x1920 story card. Shares the PNG when the browser allows file sharing, otherwise downloads it. */
async function shareStoryImage(x: { trip: string; when: string; route: string; stats: string[]; tagline: string }) {
  if (typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1920;
  const g = canvas.getContext('2d');
  if (!g) return false;
  g.fillStyle = '#17351f'; g.fillRect(0, 0, 1080, 1920);
  g.fillStyle = '#f5df8a'; g.beginPath(); g.arc(850, 300, 150, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#2f5d4a'; g.beginPath(); g.moveTo(0, 1500); g.lineTo(260, 1280); g.lineTo(520, 1430); g.lineTo(780, 1180); g.lineTo(1080, 1380); g.lineTo(1080, 1920); g.lineTo(0, 1920); g.closePath(); g.fill();
  g.fillStyle = '#10251a'; g.beginPath(); g.moveTo(0, 1660); g.lineTo(320, 1480); g.lineTo(650, 1620); g.lineTo(1080, 1440); g.lineTo(1080, 1920); g.lineTo(0, 1920); g.closePath(); g.fill();
  const wrap = (text: string, max: number) => {
    const words = text.split(/\s+/); const lines: string[] = []; let line = '';
    for (const w of words) { if ((line + ' ' + w).trim().length > max && line) { lines.push(line); line = w; } else line = (line + ' ' + w).trim(); }
    if (line) lines.push(line);
    return lines.slice(0, 4);
  };
  g.fillStyle = '#faf6ee'; g.font = '700 54px Georgia, serif'; g.fillText('Sendera', 90, 170);
  g.font = '400 38px Arial, sans-serif'; g.fillStyle = '#cfe3d2'; g.fillText(x.when, 90, 250);
  g.fillStyle = '#faf6ee'; g.font = '700 104px Georgia, serif';
  wrap(x.trip, 16).forEach((line, i) => g.fillText(line, 90, 430 + i * 118));
  g.font = '400 42px Arial, sans-serif'; g.fillStyle = '#f5df8a';
  wrap(x.route, 34).forEach((line, i) => g.fillText(line, 90, 900 + i * 58));
  g.fillStyle = '#faf6ee'; g.font = '700 52px Arial, sans-serif';
  x.stats.slice(0, 4).forEach((line, i) => g.fillText(line, 90, 1160 + i * 82));
  g.font = 'italic 44px Georgia, serif'; g.fillStyle = '#cfe3d2'; g.fillText(x.tagline, 90, 1740);
  g.font = '700 38px Arial, sans-serif'; g.fillStyle = '#faf6ee'; g.fillText('getsendera.com', 90, 1810);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return false;
  const file = new File([blob], 'sendera-recap.png', { type: 'image/png' });
  const nav = navigator as any;
  try {
    if (nav.canShare?.({ files: [file] })) { await nav.share({ files: [file] }); return false; }
  } catch { return false; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = 'sendera-recap.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

/** The Sendera ridge line, quiet along the bottom of every slide. */
function Ridge({ color }: { color: string }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90, opacity: 0.12 }}>
      <Svg width="100%" height="90" viewBox="0 0 400 90" preserveAspectRatio="none">
        <Path d="M0 60 L70 30 L130 55 L210 15 L290 50 L350 28 L400 45 L400 90 L0 90 Z" fill={color} />
        <Circle cx={210} cy={15} r={4} fill={color} />
      </Svg>
    </View>
  );
}
