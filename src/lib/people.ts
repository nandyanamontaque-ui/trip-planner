import { fmtDate, legRanges } from './dates';
import type { TripData } from './trip-data';

/** Everyone on a trip: people who joined, then travelers who haven't joined yet. */
export type Person = { id: string; name: string; guest: boolean };

export function tripPeople(d: TripData): Person[] {
  return [
    ...d.members.map((m) => ({ id: m.user_id, name: m.profiles?.display_name || '?', guest: false })),
    ...(d.guests ?? []).map((g) => ({ id: g.id, name: g.name, guest: true })),
  ];
}

export const personName = (d: TripData, id: string) =>
  d.members.find((m) => m.user_id === id)?.profiles?.display_name || d.guests?.find((g) => g.id === id)?.name || '?';

/** True when a guest already appears in money or bookings (so removing them would break things). */
export const guestInUse = (d: TripData, id: string) =>
  d.expenses.some((e) => e.paid_by === id) || d.shares.some((s) => s.user_id === id) ||
  d.settlements.some((s) => s.from_user === id || s.to_user === id) || d.bookings.some((b) => b.travelers.includes(id));

/** Stop names for pickers. When a stop name repeats (Medellín, Jardín, Medellín), the dates are added so they can be told apart. */
export function legLabels(d: TripData, lang: string): Record<string, string> {
  const r = legRanges(d.trip.start_date, d.legs.map((l) => l.nights));
  const out: Record<string, string> = {};
  d.legs.forEach((l, i) => {
    const dup = d.legs.filter((x) => x.name === l.name).length > 1;
    const f = (x: Date) => fmtDate(x, lang, { month: 'short', day: 'numeric' });
    out[l.id] = dup ? `${l.name} · ${f(r[i].start)}–${f(r[i].end)}` : l.name;
  });
  return out;
}
