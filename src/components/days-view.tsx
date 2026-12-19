import { legColor, tint } from '@/lib/stop-colors';
import { Fragment, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, View } from 'react-native';

import { addDays, fmtDate, legRanges, nightsBetween, parseDay, toDay } from '@/lib/dates';
import { km } from '@/lib/geo';
import { hoursOn } from '@/lib/hours';
import { dayPace, hopHours } from '@/lib/pace';
import { useForecast, weatherIcon } from '@/lib/weather';
import { fmtDuration, gRoute, stars, type GRoute } from '@/lib/gmaps';
import { useColors } from '@/lib/theme';
import type { TripData, useTrip } from '@/lib/trip-data';
import type { Leg, Place } from '@/lib/types';

import { fmtTime, KIND_ICON } from './bookings-view';
import { PlaceSearch } from './place-search';
import { Btn, Card, Chip, Field, T } from './ui';

type Api = ReturnType<typeof useTrip>;

const fmtHours = (h: number) => (h % 1 ? h.toFixed(1) : String(h));

export function DaysView({ d, api }: { d: TripData; api: Api }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const r = legRanges(d.trip.start_date, d.legs.map((l) => l.nights));
  const used = d.legs.reduce((s, l) => s + l.nights, 0);
  const total = Math.max(used, d.trip.end_date ? nightsBetween(d.trip.start_date, d.trip.end_date) : 0);
  const start = parseDay(d.trip.start_date);
  const legAt = (k: number) => d.legs.findIndex((l, i) => k >= r[i].firstDay && k < r[i].firstDay + l.nights);
  const absDay = (legId: string, di: number) => r[d.legs.findIndex((l) => l.id === legId)].firstDay + di;
  const valid = (p: { leg_id: string; day_index: number | null }) => {
    const leg = d.legs.find((l) => l.id === p.leg_id);
    return p.day_index != null && leg != null && p.day_index < leg.nights;
  };
  const unplanned = d.places.filter((p) => !valid(p));
  const long = { weekday: 'long', month: 'short', day: 'numeric' } as const;
  const [adding, setAdding] = useState<number | null>(null);

  return (
    <View style={{ gap: 12 }}>
      <T variant="small" style={{ color: c.mute }}>{t('days.help')}</T>
      {Array.from({ length: total }, (_, k) => {
        const li = legAt(k);
        const leg = d.legs[li];
        const travel = li > 0 && r[li].firstDay === k ? d.legs[li - 1] : null;
        const items = d.places.filter((p) => valid(p) && absDay(p.leg_id, p.day_index!) === k);
        const day = toDay(addDays(start, k));
        const books = [
          ...d.bookings.filter((b) => b.start_date === day).map((b) => ({ b, time: b.start_time, text: b.kind === 'stay' ? t('bookings.checkIn', { t: b.title }) : b.title })),
          ...d.bookings.filter((b) => b.kind === 'stay' && b.end_date === day && b.end_date !== b.start_date).map((b) => ({ b, time: b.end_time, text: t('bookings.checkOut', { t: b.title }) })),
        ].sort((x, y) => (x.time ?? '').localeCompare(y.time ?? ''));
        return (
          <Card key={k} style={{ gap: 8, borderLeftWidth: 6, borderLeftColor: (leg && legColor(d.legs, leg.id)) || c.line }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <T variant="h3">{t('days.day', { n: k + 1 })}</T>
              {d.trip.dates_set !== false && <T variant="label" style={{ color: c.mute }}>{fmtDate(addDays(start, k), i18n.language, long)}</T>}
              {leg && d.trip.dates_set !== false && <DayWeatherChip leg={leg} first={toDay(addDays(start, r[li].firstDay))} last={toDay(addDays(start, r[li].firstDay + leg.nights))} day={day} />}
              <View style={{ marginLeft: 'auto' }}><Chip color={leg ? legColor(d.legs, leg.id) : null} text={leg?.name ?? t('days.noStop')} /></View>
            </View>
            {travel && <T variant="small" style={{ color: c.mute }}>{t('days.travel', { from: travel.name, to: leg.name })}</T>}
            <DayNote text={d.notes[k] ?? ''} onSave={(body) => api.saveDayNote(k, body)} />
            {(() => {
              const pace = dayPace(items.length, travel ? hopHours(d, li) : null);
              return pace && (
                <View style={{ backgroundColor: tint(c.sun, '22'), borderRadius: 10, padding: 10 }}>
                  <T variant="small">🐢 {pace === 'packed' ? t('pace.packed', { n: items.length }) : t('pace.travelDay', { h: fmtHours(hopHours(d, li) ?? 0) })}</T>
                </View>
              );
            })()}
            {books.map(({ b, time, text }, j) => (
              <View key={`${b.id}-${j}`} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', borderLeftWidth: 3, borderLeftColor: c.accent, paddingLeft: 10, paddingVertical: 4 }}>
                <T>{KIND_ICON[b.kind]}</T>
                <T variant="small" style={{ flex: 1 }}>{text}{b.from_place || b.to_place ? ` · ${b.from_place ?? '?'} → ${b.to_place ?? '?'}` : ''}</T>
                {!!time && <T variant="label" style={{ color: c.mute }}>{fmtTime(time, i18n.language)}</T>}
              </View>
            ))}
            {items.length === 0 && books.length === 0 ? (d.notes[k]?.trim() ? null : <T variant="small" style={{ color: c.mute }}>{t('days.nothing')}</T>) : items.map((p, j) => (
              <Fragment key={p.id}>
                {j > 0 && <Hop a={items[j - 1]} b={p} />}
                <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: tint(legColor(d.legs, p.leg_id) ?? '#888888'), borderRadius: 10, paddingLeft: 12 }}>
                  <View style={{ flex: 1, paddingVertical: 8 }}>
                    <T>{p.name}</T>
                    {(p.kind || p.rating != null) && <T variant="small" style={{ color: c.mute }}>{[p.kind, stars(p.rating ?? null, p.rating_count ?? null, i18n.language)].filter(Boolean).join(' · ')}</T>}
                    <OpenHours p={p} day={day} />
                  </View>
                  {p.maps_url && (
                    <Pressable onPress={() => Linking.openURL(p.maps_url!)} accessibilityRole="link" accessibilityLabel={t('places.openMaps')}
                      style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                      <T style={{ color: c.hero }}>↗</T>
                    </Pressable>
                  )}
                  <Pressable onPress={() => api.setPlaceDay(p.id, null)} accessibilityRole="button" accessibilityLabel={t('days.clear')}
                    style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                    <T style={{ color: c.mute }}>✕</T>
                  </Pressable>
                </View>
              </Fragment>
            ))}
            {leg && (adding === k ? (
              <PlaceSearch placeholder={t('days.addPh', { place: leg.name })} buttonLabel="+"
                near={leg.lat != null && leg.lon != null ? { lat: leg.lat, lon: leg.lon } : null}
                onPick={(g) => { api.addPlace(leg.id, g, k - r[li].firstDay); setAdding(null); }} />
            ) : (
              <Pressable onPress={() => setAdding(k)} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 6 }}>
                <T variant="label" style={{ color: c.hero }}>+ {t('days.addPlace')}</T>
              </Pressable>
            ))}
          </Card>
        );
      })}
      {total > 0 && (() => {
        // The last morning: check-outs and the trip home happen on the day after the last night.
        const k = total;
        const day = toDay(addDays(start, k));
        const books = [
          ...d.bookings.filter((b) => b.start_date === day).map((b) => ({ b, time: b.start_time, text: b.kind === 'stay' ? t('bookings.checkIn', { t: b.title }) : b.title })),
          ...d.bookings.filter((b) => b.kind === 'stay' && b.end_date === day && b.end_date !== b.start_date).map((b) => ({ b, time: b.end_time, text: t('bookings.checkOut', { t: b.title }) })),
        ].sort((x, y) => (x.time ?? '').localeCompare(y.time ?? ''));
        const last = d.legs.at(-1);
        return (
          <Card style={{ gap: 8, borderLeftWidth: 6, borderLeftColor: (last && legColor(d.legs, last.id)) || c.line, borderStyle: 'dashed' }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
              <T variant="h3">{t('days.day', { n: k + 1 })}</T>
              {d.trip.dates_set !== false && <T variant="label" style={{ color: c.mute }}>{fmtDate(addDays(start, k), i18n.language, long)}</T>}
              <View style={{ marginLeft: 'auto' }}><Chip color={null} text={`🧳 ${t('days.departure')}`} /></View>
            </View>
            <DayNote text={d.notes[k] ?? ''} onSave={(body) => api.saveDayNote(k, body)} />
            {books.length === 0 ? <T variant="small" style={{ color: c.mute }}>{t('days.departureEmpty')}</T> : books.map(({ b, time, text }, j) => (
              <View key={`${b.id}-${j}`} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', borderLeftWidth: 3, borderLeftColor: c.accent, paddingLeft: 10, paddingVertical: 4 }}>
                <T>{KIND_ICON[b.kind]}</T>
                <T variant="small" style={{ flex: 1 }}>{text}{b.from_place || b.to_place ? ` · ${b.from_place ?? '?'} → ${b.to_place ?? '?'}` : ''}</T>
                {!!time && <T variant="label" style={{ color: c.mute }}>{fmtTime(time, i18n.language)}</T>}
              </View>
            ))}
          </Card>
        );
      })()}
      <Card style={{ gap: 10, backgroundColor: c.soft }}>
        <T variant="h3">{t('days.unplanned')}</T>
        {unplanned.length === 0 && <T variant="small" style={{ color: c.mute }}>{t('days.none')}</T>}
        {unplanned.map((p) => {
          const li = d.legs.findIndex((l) => l.id === p.leg_id);
          const leg = d.legs[li];
          if (!leg) return null;
          return (
            <View key={p.id} style={{ gap: 6 }}>
              <T variant="bold">{p.name} <T variant="small" style={{ color: c.mute }}>· {leg.name}</T></T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {Array.from({ length: leg.nights }, (_, di) => (
                  <Pressable key={di} onPress={() => api.setPlaceDay(p.id, di)} accessibilityRole="button" accessibilityLabel={`${t('days.pickDay')}: ${t('days.day', { n: r[li].firstDay + di + 1 })}`}
                    style={({ pressed }) => ({ borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.accent : c.card, borderRadius: 20, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' })}>
                    <T variant="label">{t('days.day', { n: r[li].firstDay + di + 1 })}{d.trip.dates_set === false ? '' : ` · ${fmtDate(addDays(start, r[li].firstDay + di), i18n.language)}`}</T>
                  </Pressable>
                ))}
              </View>
            </View>
          );
        })}
      </Card>
    </View>
  );
}

/** How far apart two plans in a day are, and how long it takes to get between them. */
function Hop({ a, b }: { a: Place; b: Place }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const ok = a.lat != null && a.lon != null && b.lat != null && b.lon != null;
  const straight = ok ? km(a.lat!, a.lon!, b.lat!, b.lon!) : 0;
  const mode = straight < 1.5 ? 'walk' : 'drive';
  const [real, setReal] = useState<GRoute | undefined>(undefined);
  useEffect(() => {
    setReal(undefined);
    if (!ok || straight < 0.05) return;
    let live = true;
    gRoute({ lat: a.lat!, lon: a.lon! }, { lat: b.lat!, lon: b.lon! }, mode).then((r) => { if (live) setReal(r); });
    return () => { live = false; };
  }, [a.lat, a.lon, b.lat, b.lon]);
  if (!ok) return null;
  // Without Google: winding streets are ~1.3x the straight line; walk ~4.5 km/h, city driving ~25 km/h.
  const roughKm = straight * 1.3;
  const hours = real ? real.hours : roughKm / (mode === 'walk' ? 4.5 : 25);
  const dist = real ? real.km : roughKm;
  const nf = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: dist < 10 ? 1 : 0 });
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 14 }}>
      <View style={{ width: 2, height: 18, borderLeftWidth: 2, borderStyle: 'dotted', borderColor: c.mute }} />
      <T variant="small" style={{ color: c.mute }}>
        {mode === 'walk' ? '🚶' : '🚗'} {real ? '' : '~'}{fmtDuration(hours, i18n.language)} · {nf.format(dist)} km{real ? '' : ` ${t('days.rough')}`}
      </T>
    </View>
  );
}

/** Forecast for one day at the stop, once it's within about two weeks. */
function DayWeatherChip({ leg, first, last, day }: { leg: Leg; first: string; last: string; day: string }) {
  const { i18n } = useTranslation();
  const c = useColors();
  const w = useForecast(leg.lat, leg.lon, first, last, i18n.language === 'es' ? 'c' : 'f')[day];
  if (!w) return null;
  return (
    <T variant="label" style={{ color: c.mute }}>
      {weatherIcon(w.code)} {w.hi}° / {w.lo}°{w.rain != null && w.rain >= 40 ? ` · 💧${w.rain}%` : ''}
    </T>
  );
}

/** Shared notes for the day: train times, meeting spots, reminders for the crew. */
function DayNote({ text, onSave }: { text: string; onSave: (body: string) => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  if (editing) {
    return (
      <View style={{ gap: 6 }}>
        <Field value={draft} onChangeText={setDraft} multiline maxLength={2000} placeholder={t('days.notePh')} accessibilityLabel={t('days.note')}
          style={{ minHeight: 80, textAlignVertical: 'top' }} autoFocus />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn small title={t('common.save')} onPress={() => { onSave(draft.trim()); setEditing(false); }} />
          <Btn small kind="ghost" title={t('common.cancel')} onPress={() => { setDraft(text); setEditing(false); }} />
        </View>
      </View>
    );
  }
  if (!text) {
    return (
      <Pressable onPress={() => { setDraft(''); setEditing(true); }} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
        <T variant="label" style={{ color: c.mute }}>📝 {t('days.addNote')}</T>
      </Pressable>
    );
  }
  return (
    <Pressable onPress={() => { setDraft(text); setEditing(true); }} accessibilityRole="button" accessibilityHint={t('days.editNote')}
      style={{ backgroundColor: c.soft, borderRadius: 10, padding: 10, flexDirection: 'row', gap: 8 }}>
      <T>📝</T>
      <T variant="small" style={{ flex: 1, lineHeight: 20 }}>{text}</T>
    </Pressable>
  );
}

/** Opening hours for the day, and a warning when the place is closed that day. */
function OpenHours({ p, day }: { p: Place; day: string }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const h = hoursOn(p.hours, day);
  if (!h) return null;
  if ('closed' in h) return <T variant="small" style={{ color: c.danger }}>⚠️ {t('days.closed')}</T>;
  if ('allDay' in h) return <T variant="small" style={{ color: c.mute }}>🕘 {t('days.open24')}</T>;
  const txt = h.spans.map((s) => `${fmtTime(s.open, i18n.language)}–${s.close ? fmtTime(s.close, i18n.language) : '?'}`).join(', ');
  return <T variant="small" style={{ color: c.mute }}>🕘 {t('days.openHours', { hours: txt })}</T>;
}
