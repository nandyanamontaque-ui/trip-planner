import { parseDay } from './dates';
import type { Hours } from './types';

const hhmm = (h: number, m: number) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

/**
 * What a place's opening hours look like on one date ('YYYY-MM-DD').
 * null = we don't know its hours. Times are local to the place, as Google gives them.
 */
export function hoursOn(hours: Hours | null | undefined, day: string): { closed: true } | { allDay: true } | { spans: { open: string; close: string | null }[] } | null {
  if (!hours || !hours.length) return null;
  // Open 24/7: Google sends one period opening Sunday 00:00 with no close.
  if (hours.length === 1 && !hours[0].close && hours[0].open.day === 0 && hours[0].open.hour === 0) return { allDay: true };
  const dow = parseDay(day).getDay();
  const spans = hours
    .filter((p) => p.open?.day === dow)
    .map((p) => ({ open: hhmm(p.open.hour, p.open.minute ?? 0), close: p.close ? hhmm(p.close.hour, p.close.minute ?? 0) : null }))
    .sort((a, b) => a.open.localeCompare(b.open));
  return spans.length ? { spans } : { closed: true };
}
