import type { Leg } from './types';

// Each stop gets its own color, used everywhere: route, days, map, bookings.
// Chosen to sit well on cream and to stay readable with white text.
export const STOP_COLORS = ['#1f8a8a', '#8e4585', '#2f7fc1', '#c98a00', '#3c8d4f', '#d6457a', '#6c5ce7', '#0f9bb5', '#b5532f', '#e4572e'];

/** Coming back to the same city keeps its color, so a there-and-back trip reads clearly. */
export function legColor(legs: Pick<Leg, 'id' | 'name'>[], legId: string | null | undefined): string | null {
  if (!legId) return null;
  const names: string[] = [];
  for (const l of legs) {
    const k = l.name.trim().toLowerCase();
    if (!names.includes(k)) names.push(k);
    if (l.id === legId) return STOP_COLORS[names.indexOf(k) % STOP_COLORS.length];
  }
  return null;
}

/** A light wash of a stop color for backgrounds (hex with alpha). */
export const tint = (hex: string, alpha = '1f') => `${hex}${alpha}`;

// Calm brand colors for the trip ticket stubs on the home page, one per trip.
const STUB_COLORS = ['#2f5d4a', '#16324a', '#1f8a8a', '#8e4585'];
export function tripColor(id: string, avoid?: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pick = STUB_COLORS[h % STUB_COLORS.length];
  return pick === avoid ? STUB_COLORS[(h + 1) % STUB_COLORS.length] : pick;
}
