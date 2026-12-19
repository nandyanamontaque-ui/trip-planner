import { legColor, tint } from '@/lib/stop-colors';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { addDays, fmtDate, legRanges, nightsBetween, parseDay, toDay } from '@/lib/dates';
import { useColors } from '@/lib/theme';
import type { TripData, useTrip } from '@/lib/trip-data';

import { fmtTime, KIND_ICON } from './bookings-view';
import { Card, Chip, T } from './ui';

type Api = ReturnType<typeof useTrip>;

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
              <T variant="label" style={{ color: c.mute }}>{fmtDate(addDays(start, k), i18n.language, long)}</T>
              <View style={{ marginLeft: 'auto' }}><Chip color={leg ? legColor(d.legs, leg.id) : null} text={leg?.name ?? t('days.noStop')} /></View>
            </View>
            {travel && <T variant="small" style={{ color: c.mute }}>{t('days.travel', { from: travel.name, to: leg.name })}</T>}
            {books.map(({ b, time, text }, j) => (
              <View key={`${b.id}-${j}`} style={{ flexDirection: 'row', gap: 8, alignItems: 'center', borderLeftWidth: 3, borderLeftColor: c.accent, paddingLeft: 10, paddingVertical: 4 }}>
                <T>{KIND_ICON[b.kind]}</T>
                <T variant="small" style={{ flex: 1 }}>{text}{b.from_place || b.to_place ? ` · ${b.from_place ?? '?'} → ${b.to_place ?? '?'}` : ''}</T>
                {!!time && <T variant="label" style={{ color: c.mute }}>{fmtTime(time, i18n.language)}</T>}
              </View>
            ))}
            {items.length === 0 && books.length === 0 ? <T variant="small" style={{ color: c.mute }}>{t('days.nothing')}</T> : items.map((p) => (
              <View key={p.id} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: tint(legColor(d.legs, p.leg_id) ?? '#888888'), borderRadius: 10, paddingLeft: 12 }}>
                <T style={{ flex: 1, paddingVertical: 8 }}>{p.name}</T>
                <Pressable onPress={() => api.setPlaceDay(p.id, null)} accessibilityRole="button" accessibilityLabel={t('days.clear')}
                  style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
                  <T style={{ color: c.mute }}>✕</T>
                </Pressable>
              </View>
            ))}
          </Card>
        );
      })}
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
                    <T variant="label">{t('days.day', { n: r[li].firstDay + di + 1 })} · {fmtDate(addDays(start, r[li].firstDay + di), i18n.language)}</T>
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
