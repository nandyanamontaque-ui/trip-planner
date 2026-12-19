import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { addDays, fmtDate, parseDay, toDay, today } from '@/lib/dates';
import { legFlag } from '@/lib/flags';
import { tripColor } from '@/lib/stop-colors';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';

import { IconBtn, T } from './ui';

type CalLeg = { id: string; nights: number; position: number; country: string | null; country_code: string | null };
type CalTrip = { id: string; name: string; start_date: string; end_date: string | null; dates_set: boolean | null; legs: CalLeg[] };
type Cell = { trip: CalTrip; flag: string; color: string };

/** Every dated trip, laid out as days: which trip and which country's flag each day gets. */
function buildDays(trips: CalTrip[]) {
  const days = new Map<string, Cell>();
  for (const trip of trips) {
    if (trip.dates_set === false || !trip.start_date) continue;
    const legs = [...trip.legs].sort((a, b) => a.position - b.position);
    const color = tripColor(trip.id);
    const start = parseDay(trip.start_date);
    const total = trip.end_date
      ? Math.round((parseDay(trip.end_date).getTime() - start.getTime()) / 86400000)
      : legs.reduce((s, l) => s + l.nights, 0);
    // Which stop each night belongs to; the last day (going home) keeps the last stop's flag.
    const legOfDay: CalLeg[] = [];
    legs.forEach((l) => { for (let n = 0; n < l.nights; n++) legOfDay.push(l); });
    for (let k = 0; k <= Math.max(0, Math.min(total, 400)); k++) {
      const leg = legOfDay[k] ?? legOfDay[legOfDay.length - 1] ?? null;
      const key = toDay(addDays(start, k));
      if (!days.has(key)) days.set(key, { trip, color, flag: leg ? legFlag(leg) : '' });
    }
  }
  return days;
}

/** A year of mini calendars with a flag on every day you're away. Tap a day to open that trip. */
export function TravelCalendar() {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [trips, setTrips] = useState<CalTrip[] | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const lang = i18n.language === 'es' ? 'es' : 'en';

  useEffect(() => {
    supabase.from('trips').select('id,name,start_date,end_date,dates_set,legs(id,nights,position,country,country_code)').order('start_date')
      .then(({ data }) => {
        const list = (Array.isArray(data) ? data : []) as CalTrip[];
        setTrips(list);
        // Open on the year of the next trip, or this year when nothing is coming up.
        const now = today();
        const next = list.find((x) => x.dates_set !== false && (x.end_date ?? x.start_date) >= now);
        setYear(next ? parseDay(next.start_date).getFullYear() : new Date().getFullYear());
      });
  }, []);

  const days = useMemo(() => buildDays(trips ?? []), [trips]);
  if (!trips || year == null) return null;

  const yearTrips = trips.filter((x) => x.dates_set !== false && x.start_date && (x.start_date.startsWith(String(year)) || (x.end_date ?? '').startsWith(String(year))));
  let away = 0;
  days.forEach((_, k) => { if (k.startsWith(String(year))) away++; });

  const cols = width > 640 ? 4 : width > 420 ? 3 : 2;
  const gap = 12;
  const monthW = width ? Math.floor((width - gap * (cols - 1)) / cols) : 0;
  const cell = Math.floor(monthW / 7);
  const mondayFirst = lang === 'es';
  const weekdays = Array.from({ length: 7 }, (_, i) => fmtDate(new Date(2024, 0, (mondayFirst ? 1 : 7) + i), lang, { weekday: 'narrow' }));
  const now = today();

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <IconBtn glyph="‹" label={t('travelCal.prev')} onPress={() => setYear(year - 1)} />
        <T variant="h3" style={{ minWidth: 56, textAlign: 'center' }}>{year}</T>
        <IconBtn glyph="›" label={t('travelCal.next')} onPress={() => setYear(year + 1)} />
        <T variant="small" style={{ color: c.mute, flex: 1, textAlign: 'right' }}>
          {yearTrips.length ? t('travelCal.summary', { trips: yearTrips.length, count: away, days: away }) : ''}
        </T>
      </View>

      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {monthW > 0 && Array.from({ length: 12 }, (_, m) => {
          const first = new Date(year, m, 1);
          const lead = (first.getDay() + (mondayFirst ? 6 : 0)) % 7;
          const len = new Date(year, m + 1, 0).getDate();
          return (
            <View key={m} style={{ width: monthW }}>
              <T variant="bold" style={{ marginBottom: 4, textTransform: 'capitalize' }}>{fmtDate(first, lang, { month: 'long' })}</T>
              <View style={{ flexDirection: 'row' }}>
                {weekdays.map((w, i) => <T key={i} variant="label" style={{ width: cell, textAlign: 'center', color: c.mute, fontSize: 10 }}>{w}</T>)}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {Array.from({ length: lead }, (_, i) => <View key={`x${i}`} style={{ width: cell, height: cell }} />)}
                {Array.from({ length: len }, (_, i) => {
                  const key = toDay(new Date(year, m, i + 1));
                  const hit = days.get(key);
                  const isToday = key === now;
                  const label = hit ? `${fmtDate(parseDay(key), lang)}: ${hit.trip.name}` : fmtDate(parseDay(key), lang);
                  const inner = (
                    <View style={{ width: cell - 2, height: cell - 2, margin: 1, borderRadius: 6, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: hit ? `${hit.color}2e` : 'transparent', borderWidth: isToday ? 1.5 : 0, borderColor: c.ink }}>
                      {hit && hit.flag
                        ? <T style={{ fontSize: Math.max(10, cell * 0.55), lineHeight: cell - 4 }}>{hit.flag}</T>
                        : <T style={{ fontSize: 10, color: hit ? c.ink : c.mute, fontWeight: hit ? '700' : '400' }}>{i + 1}</T>}
                    </View>
                  );
                  return hit
                    ? <Pressable key={key} onPress={() => router.push(`/trip/${hit.trip.id}`)} accessibilityRole="link" accessibilityLabel={label}>{inner}</Pressable>
                    : <View key={key} accessibilityLabel={label}>{inner}</View>;
                })}
              </View>
            </View>
          );
        })}
      </View>

      {yearTrips.length === 0 ? (
        <T variant="small" style={{ color: c.mute }}>{t('travelCal.none', { year })}</T>
      ) : (
        <View style={{ gap: 6 }}>
          {yearTrips.map((x) => {
            const flags = [...new Set([...x.legs].sort((a, b) => a.position - b.position).map((l) => legFlag(l)).filter(Boolean))].join(' ');
            const s = parseDay(x.start_date);
            const e = x.end_date ? parseDay(x.end_date) : null;
            return (
              <Pressable key={x.id} onPress={() => router.push(`/trip/${x.id}`)} accessibilityRole="link"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, backgroundColor: `${tripColor(x.id)}1f`, borderLeftWidth: 4, borderLeftColor: tripColor(x.id) }}>
                <T style={{ fontSize: 18 }}>{flags || '✦'}</T>
                <T variant="bold" style={{ flex: 1 }} numberOfLines={1}>{x.name}</T>
                <T variant="small" style={{ color: c.mute }}>{fmtDate(s, lang)}{e ? ` – ${fmtDate(e, lang)}` : ''}</T>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
