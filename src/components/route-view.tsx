import { legColor, tint } from '@/lib/stop-colors';
import { legFlag } from '@/lib/flags';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PanResponder, Platform, Pressable, View, type GestureResponderHandlers } from 'react-native';

import { fonts } from '@/constants/theme';
import { fmtDate, legRanges } from '@/lib/dates';
import { defaultMode, estimateHours } from '@/lib/geo';
import { routePace } from '@/lib/pace';
import { fmtDuration, gRoute, type GRoute } from '@/lib/gmaps';
import { useColors } from '@/lib/theme';
import type { useTrip, TripData } from '@/lib/trip-data';
import { MODES, type Leg, type Mode } from '@/lib/types';

import { NoteBox, TripNote } from './note-box';
import { PlaceSearch } from './place-search';
import { Btn, Card, Chip, Field, IconBtn, T } from './ui';

type Api = ReturnType<typeof useTrip>;

export function RouteView({ d, api }: { d: TripData; api: Api }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const ranges = legRanges(d.trip.start_date, d.legs.map((l) => l.nights));
  const long = { weekday: 'short', month: 'short', day: 'numeric' } as const;

  // Drag to reorder: grab the handle on a stop and move it up or down.
  const boxes = useRef<{ y: number; h: number }[]>([]);
  const [drag, setDrag] = useState<{ from: number; dy: number } | null>(null);
  const dragRef = useRef(drag); dragRef.current = drag;
  const legsRef = useRef(d.legs.length); legsRef.current = d.legs.length;
  const apiRef = useRef(api); apiRef.current = api;
  const targetOf = (from: number, dy: number) => {
    const b = boxes.current; if (!b[from]) return from;
    const center = b[from].y + b[from].h / 2 + dy;
    let to = 0;
    for (let k = 0; k < legsRef.current; k++) if (k !== from && b[k] && b[k].y + b[k].h / 2 < center) to++;
    return to;
  };
  const responders = useMemo(() => Array.from({ length: d.legs.length }, (_, i) => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => setDrag({ from: i, dy: 0 }),
    onPanResponderMove: (_e, g) => setDrag({ from: i, dy: g.dy }),
    onPanResponderRelease: (_e, g) => {
      const to = targetOf(i, g.dy);
      setDrag(null);
      if (to !== i) apiRef.current.moveLeg(i, to);
    },
    onPanResponderTerminate: () => setDrag(null),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [d.legs.length]);
  const target = drag ? targetOf(drag.from, drag.dy) : -1;
  const shiftFor = (i: number) => {
    if (!drag || i === drag.from) return 0;
    const h = boxes.current[drag.from]?.h ?? 0;
    if (drag.from < target && i > drag.from && i <= target) return -h;
    if (drag.from > target && i >= target && i < drag.from) return h;
    return 0;
  };

  return (
    <View style={{ gap: 0 }}>
      <T variant="small" style={{ color: c.mute, marginBottom: 14 }}>{t('route.help')}</T>
      <TripNote text={d.notes[-1] ?? ''} onSave={(body) => api.saveDayNote(-1, body)} />
      {routePace(d).map((p, i) => (
        <View key={i} style={{ backgroundColor: c.soft, borderLeftWidth: 4, borderLeftColor: c.sun, borderRadius: 12, padding: 12, marginBottom: 10 }}>
          <T variant="small">🐢 {p.kind === 'fast' ? t('pace.fast', { stops: p.stops, nights: p.nights }) : t('pace.short', { name: p.name, h: p.hours % 1 ? p.hours.toFixed(1) : p.hours })}</T>
        </View>
      ))}
      {d.legs.length === 0 && <Card style={{ borderStyle: 'dashed', marginBottom: 14 }}><T style={{ color: c.mute }}>{t('route.empty')}</T></Card>}
      {d.legs.map((l, i) => (
        <View key={l.id}
          onLayout={(e) => { boxes.current[i] = { y: e.nativeEvent.layout.y, h: e.nativeEvent.layout.height }; }}
          style={drag?.from === i
            ? { transform: [{ translateY: drag.dy }], zIndex: 10, opacity: 0.95, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }
            : { transform: [{ translateY: shiftFor(i) }] }}>
          <LegCard leg={l} i={i} n={d.legs.length} d={d} api={api} handle={responders[i]?.panHandlers} dragging={drag?.from === i}
            dates={d.trip.dates_set === false
              ? t('route.dayRange', { a: ranges[i].firstDay + 1, b: ranges[i].firstDay + l.nights + 1 })
              : `${fmtDate(ranges[i].start, i18n.language, long)} – ${fmtDate(ranges[i].end, i18n.language, long)}`} />
          {i < d.legs.length - 1 && <TravelRow a={l} b={d.legs[i + 1]} d={d} api={api} />}
        </View>
      ))}
      <Card style={{ gap: 8, marginTop: 16, backgroundColor: c.soft }}>
        <T variant="h3">{t('route.addStop')}</T>
        <PlaceSearch cities placeholder={t('route.addStopPh')} buttonLabel={t('route.addStop')} onPick={api.addLeg}
 />
      </Card>
    </View>
  );
}

function LegCard({ leg, i, n, d, api, dates, handle, dragging }: { leg: Leg; i: number; n: number; d: TripData; api: Api; dates: string; handle?: GestureResponderHandlers; dragging?: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const [arm, setArm] = useState(false);
  useEffect(() => { if (!arm) return; const x = setTimeout(() => setArm(false), 4000); return () => clearTimeout(x); }, [arm]);
  // In time order: by day, then the order they were added. Places not on a day yet go last.
  const places = d.places.filter((p) => p.leg_id === leg.id)
    .sort((a, b) => (a.day_index ?? 1e9) - (b.day_index ?? 1e9) || a.position - b.position);
  const col = legColor(d.legs, leg.id) ?? c.hero;
  const near = leg.lat != null && leg.lon != null ? { lat: leg.lat, lon: leg.lon } : null;

  return (
    <Card style={{ gap: 10, borderLeftWidth: 6, borderLeftColor: col }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {n > 1 && (
          <View {...handle} accessibilityRole="adjustable" accessibilityLabel={t('route.drag')}
            // @ts-expect-error web-only styles: stop the page from scrolling while dragging, show a grab cursor
            style={{ width: 28, height: 40, marginLeft: -6, marginRight: -4, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: dragging ? c.soft : 'transparent', ...(Platform.OS === 'web' ? { cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none' } : null) }}>
            <T style={{ color: c.mute, fontSize: 20, lineHeight: 22 }}>⠿</T>
          </View>
        )}
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: col, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ color: '#fff', fontFamily: fonts.bodyBold }}>{i + 1}</T>
        </View>
        <View style={{ flex: 1 }}>
          <T variant="h3" numberOfLines={1}>{leg.name}</T>
          {leg.country && <T variant="small" style={{ color: c.mute }}>{leg.country}{legFlag(leg) ? ` ${legFlag(leg)}` : ''}</T>}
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
          <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: tint(col), borderRadius: 10, paddingLeft: 12 }}>
            <T style={{ flex: 1, paddingVertical: 8 }}>{p.name}</T>
            {p.day_index != null && <Chip color={col} text={t('days.day', { n: dayNumber(d, leg.id, p.day_index) })} />}
            <Pressable onPress={() => api.removePlace(p.id)} accessibilityRole="button" accessibilityLabel={`${t('common.delete')} ${p.name}`}
              style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ color: c.mute }}>✕</T>
            </Pressable>
          </View>
        ))}
        <PlaceSearch placeholder={t('route.addPlacePh')} buttonLabel="+" near={near} onPick={(g) => api.addPlace(leg.id, g)} />
        <NoteBox text={leg.note ?? ''} onSave={(body) => api.setLegNote(leg.id, body)}
          addLabel={t('route.addStopNote')} placeholder={t('route.stopNotePh')} label={t('route.stopNote', { place: leg.name })} />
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
  // Real road or rail time from Google when we can get it; buses take a bit longer than a car.
  const [real, setReal] = useState<GRoute | undefined>(undefined);
  const gMode = mode === 'bus' || mode === 'car' ? 'drive' : mode === 'train' ? 'transit' : null;
  useEffect(() => {
    setReal(undefined);
    if (!gMode || a.lat == null || a.lon == null || b.lat == null || b.lon == null) return;
    let live = true;
    gRoute({ lat: a.lat, lon: a.lon }, { lat: b.lat, lon: b.lon }, gMode).then((r) => { if (live) setReal(r); });
    return () => { live = false; };
  }, [gMode, a.lat, a.lon, b.lat, b.lon]);
  const realHours = real ? Math.round(real.hours * (mode === 'bus' ? 1.25 : 1) * 4) / 4 : null;
  const est = realHours ?? estimateHours(a, b, mode);
  const edited = seg?.hours != null;
  const hours = edited ? Number(seg!.hours) : est;
  const nf = new Intl.NumberFormat(i18n.language === 'es' ? 'es' : 'en-US', { maximumFractionDigits: 1 });
  const [text, setText] = useState(hours != null ? String(hours) : '');
  useEffect(() => { setText(hours != null ? String(hours) : ''); }, [hours]);
  const cur = { mode, hours: seg?.hours ?? null, note: seg?.note ?? null };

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
        {hours != null && <Chip tone={edited ? 'accent' : 'soft'} text={edited ? t('route.yours') : realHours != null ? t('route.google') : t('route.estimate')} />}
        {edited && est != null && <Btn small kind="quiet" title={t('route.useEstimate', { h: nf.format(est) })} onPress={() => api.setSegment(a.id, b.id, { hours: null }, cur)} />}
      </View>
      {real && (
        <T variant="small" style={{ color: c.mute }}>
          {t(mode === 'train' ? 'route.realTransit' : 'route.realRoad', { time: fmtDuration(real.hours, i18n.language), km: Math.round(real.km) })}
          {mode === 'bus' ? ` ${t('route.busNote')}` : ''}
        </T>
      )}
      {real === null && gMode && <T variant="small" style={{ color: c.mute }}>{t('route.noRoute')}</T>}
      <NoteBox text={seg?.note ?? ''} onSave={(body) => api.setSegment(a.id, b.id, { note: body || null }, cur)}
        addLabel={t('route.addTravelNote')} placeholder={t('route.travelNotePh')} label={t('route.travelNote', { from: a.name, to: b.name })} />
    </View>
  );
}
