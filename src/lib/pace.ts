import { defaultMode, estimateHours } from './geo';
import type { TripData } from './trip-data';

/** Hours to get from one stop to the next: what someone typed, else a rough estimate. */
export function hopHours(d: Pick<TripData, 'legs' | 'segments'>, i: number): number | null {
  const a = d.legs[i - 1], b = d.legs[i];
  if (!a || !b) return null;
  const seg = d.segments.find((s) => s.from_leg === a.id && s.to_leg === b.id);
  return seg?.hours ?? estimateHours(a, b, seg?.mode ?? defaultMode(a, b));
}

export type PaceNote =
  | { kind: 'fast'; stops: number; nights: number }
  | { kind: 'short'; name: string; hours: number };

/** Gentle warnings for the whole route: too many stops for the nights, or a 1-night stop that's mostly travel. */
export function routePace(d: Pick<TripData, 'legs' | 'segments'>): PaceNote[] {
  const out: PaceNote[] = [];
  const nights = d.legs.reduce((s, l) => s + l.nights, 0);
  if (d.legs.length >= 4 && nights / d.legs.length < 2) out.push({ kind: 'fast', stops: d.legs.length, nights });
  d.legs.forEach((l, i) => {
    const h = hopHours(d, i);
    if (i > 0 && l.nights <= 1 && h != null && h >= 4) out.push({ kind: 'short', name: l.name, hours: h });
  });
  return out;
}

/** A day is packed when it has lots of plans, or plans on top of a long travel day. */
export function dayPace(plans: number, travelHours: number | null): 'packed' | 'travel' | null {
  if (plans >= 6) return 'packed';
  if (travelHours != null && travelHours >= 3 && plans >= 3) return 'travel';
  return null;
}
