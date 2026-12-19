// Talks to our "maps" server function, which asks Google. Returns null when Google isn't set up or fails,
// so callers can fall back to OpenStreetMap and rough estimates.
import { supabase } from './supabase';

export type GPlace = {
  id: string; name: string; address: string; lat: number; lon: number;
  rating: number | null; rating_count: number | null; price: string | null; kind: string | null; maps_url: string | null;
  country: string | null; country_code: string | null; hours?: import('./types').Hours | null;
};
export type RouteMode = 'drive' | 'walk' | 'transit' | 'bike';
export type GRoute = { hours: number; km: number } | null;

let off = false; // flips on after a "not set up" answer so we stop asking this session
const routes = new Map<string, Promise<GRoute | undefined>>();

async function call(body: Record<string, unknown>) {
  if (off) return null;
  const { data, error } = await supabase.functions.invoke('maps', { body });
  if (error) {
    const status = (error as any)?.context?.status;
    if (status === 503) off = true;
    return null;
  }
  return data as any;
}

export async function gSearch(q: string, lang: string, near?: { lat: number; lon: number } | null): Promise<GPlace[] | null> {
  const r = await call({ action: 'search', q, lang, near: near ?? null });
  return r && Array.isArray(r.results) ? (r.results as GPlace[]) : null;
}

/** Real travel time. undefined = couldn't ask (use an estimate); null = Google found no route. */
export function gRoute(from: { lat: number; lon: number }, to: { lat: number; lon: number }, mode: RouteMode): Promise<GRoute | undefined> {
  const k = `${mode}|${from.lat.toFixed(4)},${from.lon.toFixed(4)}|${to.lat.toFixed(4)},${to.lon.toFixed(4)}`;
  let p = routes.get(k);
  if (!p) {
    p = call({ action: 'route', from, to, mode }).then((r) => (r == null ? undefined : r.found ? { hours: Number(r.hours), km: Number(r.km) } : null));
    p.then((v) => { if (v === undefined) routes.delete(k); });
    routes.set(k, p);
  }
  return p;
}

export const stars = (rating: number | null, count: number | null, lang: string) =>
  rating == null ? '' : `★ ${rating.toFixed(1)}${count ? ` (${new Intl.NumberFormat(lang).format(count)})` : ''}`;

export function fmtDuration(hours: number, lang: string) {
  const mins = Math.max(1, Math.round(hours * 60));
  if (mins < 60) return lang === 'es' ? `${mins} min` : `${mins} min`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}
