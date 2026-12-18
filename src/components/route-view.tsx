import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { fmtDate, legRanges } from '@/lib/dates';
import { defaultMode, estimateHours } from '@/lib/geo';
import { useColors } from '@/lib/theme';
import type { useTrip, TripData } from '@/lib/trip-data';
import { MODES, type Leg, type Mode } from '@/lib/types';

import { PlaceSearch } from './place-search';
import { Btn, Card, Chip, Field, IconBtn, T } from './ui';

type Api = ReturnType<typeof useTrip>;

export function RouteView({ d, api }: { d: TripData; api: Api }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const ranges = legRanges(d.trip.start_date, d.legs.map((l) => l.nights));
  const long = { weekday: 'short', month: 'short', day: 'numeric' } as const;

  return (
    <View style={{ gap: 0 }}>
      <T variant="small" style={{ color: c.mute, marginBottom: 14 }}>{t('route.help')}</T>
      {d.legs.length === 0 && <Card style={{ borderStyle: 'dashed', marginBottom: 14 }}><T style={{ color: c.mute }}>{t('route.empty')}</T></Card>}
      {d.legs.map((l, i) => (
        <View key={l.id}>
          <LegCard leg={l} i={i} n={d.legs.length} d={d} api={api}
            dates={`${fmtDate(ranges[i].start, i18n.language, long)} – ${fmtDate(ranges[i].end, i18n.language, long)}`} />
          {i < d.legs.length - 1 && <TravelRow a={l} b={d.legs[i + 1]} d={d} api={api} />}
        </View>
      ))}
      <Card style={{ gap: 8, marginTop: 16, backgroundColor: c.soft }}>
        <T variant="h3">{t('route.addStop')}</T>
        <PlaceSearch placeholder={t('route.addStopPh')} buttonLabel={t('route.addStop')} onPick={api.addLeg}
 />
      </Card>
    </View>
  );
}

function LegCard({ leg, i, n, d, api, dates }: { leg: Leg; i: number; n: number; d: TripData; api: Api; dates: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const [arm, setArm] = useState(false);
  useEffect(() => { if (!arm) return; const x = setTimeout(() => setArm(false), 4000); return () => clearTimeout(x); }, [arm]);
  const places = d.places.filter((p) => p.leg_id === leg.id);
  const near = leg.lat != null && leg.lon != null ? { lat: leg.lat, lon: leg.lon } : null;

  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c.hero, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ color: c.heroInk, fontFamily: fonts.bodyBold }}>{i + 1}</T>
        </View>
        <View style={{ flex: 1 }}>
          <T variant="h3" numberOfLines={1}>{leg.name}</T>
          {leg.country && <T variant="small" style={{ color: c.mute }}>{leg.country}</T>}
        </View>
        <IconBtn glyph="↑" label={t('route.moveUp')} disabled={i === 0} onPress={() => api.moveLeg(i, i - 1)} />
        <IconBtn glyph="↓" label={t('route.moveDown')} disabled={i === n - 1} onPress={() => api.moveLeg(i, i + 1)} />
        <IconBtn glyph={arm ? '!' : '✕'} label={arm ? t('route.removeSure') : t('route.remove')}
          onPress={() => (arm ? api.removeLeg(leg.id) : setArm(true))} />
      </View>
      {arm && <T variant="small" style={{ color: c.danger }}>{t('route.removeSure')}</T>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', paddingLeft: 42 }}>
        <T variant="bold">{dates}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T variant="label" style={{ color: c.mute }}>{t('route.nights')}</T>
          <IconBtn glyph="−" label="−1" disabled={leg.nights <= 0} onPress={() => api.setNights(leg.id, leg.nights - 1)} />
          <T variant="bold" style={{ minWidth: 22, textAlign: 'center' }}>{leg.nights}</T>
          <IconBtn glyph="+" label="+1" onPress={() => api.setNights(leg.id, leg.nights + 1)} />
        </View>
      </View>
      <View style={{ gap: 6, paddingLeft: 42 }}>
        {places.map((p) => (
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.soft, borderRadius: 10, paddingLeft: 12 }}>
            <T style={{ flex: 1, paddingVertical: 8 }}>{p.name}</T>
            {p.day_index != null && <Chip tone="sage" text={t('days.day', { n: dayNumber(d, leg.id, p.day_index) })} />}
            <Pressable onPress={() => api.removePlace(p.id)} accessibilityRole="button" accessibilityLabel={`${t('common.delete')} ${p.name}`}
              style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ color: c.mute }}>✕</T>
            </Pressable>
          </View>
        ))}
        <PlaceSearch placeholder={t('route.addPlacePh')} buttonLabel="+" near={near} onPick={(g) => api.addPlace(leg.id, g)} />
      </View>
    </Card>
  );
}

/** Trip-wide day number (1-based) for a place's day within its stop. */
export function dayNumber(d: TripData, legId: string, dayIndex: number) {
  const r = legRanges(d.trip.start_date, d.legs.map((l) => l.nights));
  const i = d.legs.findIndex((l) => l.id === legId);
  return (r[i]?.firstDay ?? 0) + dayIndex + 1;
}

function TravelRow({ a, b, d, api }: { a: Leg; b: Leg; d: TripData; api: Api }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const seg = d.segments.find((s) => s.from_leg === a.id && s.to_leg === b.id);
  const mode: Mode = seg?.mode ?? defaultMode(a, b);
  const est = estimateHours(a, b, mode);
  const edited = seg?.hours != null;
  const hours = edited ? Number(seg!.hours) : est;
  const nf = new Intl.NumberFormat(i18n.language === 'es' ? 'es' : 'en-US', { maximumFractionDigits: 1 });
  const [text, setText] = useState(hours != null ? String(hours) : '');
  useEffect(() => { setText(hours != null ? String(hours) : ''); }, [hours]);
  const cur = { mode, hours: seg?.hours ?? null };

  const commit = () => {
    const v = parseFloat(text.replace(',', '.'));
    if (isNaN(v)) { if (edited) api.setSegment(a.id, b.id, { hours: null }, cur); return; }
    if (v === hours) return;
    api.setSegment(a.id, b.id, { hours: Math.max(0, Math.min(999, v)) }, cur);
  };

  return (
    <View style={{ marginLeft: 30, borderLeftWidth: 3, borderStyle: 'dashed', borderColor: c.sage, paddingLeft: 22, paddingVertical: 12, gap: 8 }}>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {MODES.map((m) => {
          const on = m === mode;
          return (
            <Pressable key={m} onPress={() => api.setSegment(a.id, b.id, { mode: m, hours: null }, cur)} accessibilityRole="button" accessibilityState={{ selected: on }}
              style={{ borderRadius: 20, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : 'transparent', paddingHorizontal: 12, minHeight: 34, justifyContent: 'center' }}>
              <T variant="label" style={{ color: on ? c.bg : c.ink }}>{t(`modes.${m}`)}</T>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <T variant="small" style={{ color: c.mute }}>{hours == null ? t('route.noEstimate') : edited ? '' : t('route.about')}</T>
        <Field value={text} onChangeText={setText} onBlur={commit} onSubmitEditing={commit} keyboardType="decimal-pad" inputMode="decimal"
          accessibilityLabel={t('route.hours')} style={{ width: 80, minHeight: 40 }} />
        <T variant="small" style={{ color: c.mute }}>{t('route.hours')}</T>
        {hours != null && <Chip tone={edited ? 'accent' : 'soft'} text={edited ? t('route.yours') : t('route.estimate')} />}
        {edited && est != null && <Btn small kind="quiet" title={t('route.useEstimate', { h: nf.format(est) })} onPress={() => api.setSegment(a.id, b.id, { hours: null }, cur)} />}
      </View>
    </View>
  );
}
