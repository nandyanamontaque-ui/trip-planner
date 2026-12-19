import { useEffect, useState } from 'react';

import { addDays, parseDay, toDay, today } from './dates';

/** One day's forecast. Temperatures in the unit asked for. */
export type DayWeather = { code: number; hi: number; lo: number; rain: number | null };

const memo = new Map<string, Promise<Record<string, DayWeather>>>();

/**
 * Daily forecast from Open-Meteo (free, no key). Forecasts only reach about 16 days ahead,
 * so days further out come back missing and the app shows nothing for them.
 */
export function useForecast(lat: number | null | undefined, lon: number | null | undefined, from: string, to: string, unit: 'c' | 'f') {
  const [data, setData] = useState<Record<string, DayWeather>>({});
  useEffect(() => {
    if (lat == null || lon == null) return;
    const now = today();
    const last = toDay(addDays(parseDay(now), 15));
    const a = from < now ? now : from, b = to > last ? last : to;
    if (a > b) return;
    const key = `${lat.toFixed(2)},${lon.toFixed(2)},${a},${b},${unit}`;
    if (!memo.has(key)) {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&start_date=${a}&end_date=${b}${unit === 'f' ? '&temperature_unit=fahrenheit' : ''}`;
      memo.set(key, fetch(url).then((r) => (r.ok ? r.json() : null)).then((j) => {
        const out: Record<string, DayWeather> = {};
        const d = j?.daily;
        (d?.time ?? []).forEach((day: string, i: number) => {
          out[day] = { code: d.weather_code[i], hi: Math.round(d.temperature_2m_max[i]), lo: Math.round(d.temperature_2m_min[i]), rain: d.precipitation_probability_max?.[i] ?? null };
        });
        return out;
      }).catch(() => ({})));
    }
    let live = true;
    memo.get(key)!.then((w) => { if (live) setData(w); });
    return () => { live = false; };
  }, [lat, lon, from, to, unit]);
  return data;
}

/** A simple picture for a WMO weather code. */
export function weatherIcon(code: number) {
  if (code === 0) return '☀️';
  if (code <= 2) return '🌤️';
  if (code === 3) return '☁️';
  if (code <= 48) return '🌫️';
  if (code <= 67 || (code >= 80 && code <= 82)) return '🌧️';
  if (code <= 77 || code === 85 || code === 86) return '🌨️';
  return '⛈️';
}
