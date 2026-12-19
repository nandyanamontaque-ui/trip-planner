import { gSearch } from './gmaps';
import type { GeoResult, Leg, Mode } from './types';

export function km(aLat: number, aLon: number, bLat: number, bLon: number) {
  const R = 6371, r = Math.PI / 180;
  const dl = (bLat - aLat) * r, dg = (bLon - aLon) * r;
  const x = Math.sin(dl / 2) ** 2 + Math.cos(aLat * r) * Math.cos(bLat * r) * Math.sin(dg / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** A rough door-to-door guess in hours. People can always type their own. */
export function estimateHours(a: Leg, b: Leg, mode: Mode): number | null {
  if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) return null;
  const d = km(a.lat, a.lon, b.lat, b.lon);
  const road = d * 1.3;
  const h = { flight: d / 750 + 2.5, bus: road / 60, car: road / 75, train: road / 85, ferry: d / 30 }[mode];
  return Math.max(0.5, Math.round(h * 2) / 2);
}

export function defaultMode(a: Leg, b: Leg): Mode {
  if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) return 'car';
  return km(a.lat, a.lon, b.lat, b.lon) > 600 ? 'flight' : 'bus';
}

/** Place search using OpenStreetMap's free Nominatim service (max ~1 request/second). */
/** Google first (real businesses, ratings), OpenStreetMap when Google isn't available. */
export async function searchPlaces(q: string, lang: string, near?: { lat: number; lon: number } | null): Promise<GeoResult[]> {
  const g = await gSearch(q, lang, near).catch(() => null);
  if (g && g.length) {
    return g.map((p) => ({
      name: p.name, country: p.country, country_code: p.country_code, lat: p.lat, lon: p.lon, label: p.address,
      gplace: p.id, address: p.address, rating: p.rating, rating_count: p.rating_count, kind: p.kind, maps_url: p.maps_url, hours: p.hours ?? null,
    }));
  }
  return searchOsm(q, lang, near);
}

async function searchOsm(q: string, lang: string, near?: { lat: number; lon: number } | null): Promise<GeoResult[]> {
  const params = new URLSearchParams({ q, format: 'jsonv2', limit: '6', addressdetails: '1', 'accept-language': lang });
  if (near) {
    const d = 1.5;
    params.set('viewbox', `${near.lon - d},${near.lat + d},${near.lon + d},${near.lat - d}`);
  }
  const res = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error('search failed');
  const rows = (await res.json()) as any[];
  return rows.map((r) => {
    const a = r.address || {};
    const name = r.name || a.city || a.town || a.village || String(r.display_name).split(',')[0];
    return {
      name,
      country: a.country ?? null,
      country_code: typeof a.country_code === 'string' && /^[a-z]{2}$/.test(a.country_code) ? a.country_code : null,
      lat: Number(r.lat),
      lon: Number(r.lon),
      label: String(r.display_name),
    };
  });
}

/** Best guess for where a named spot is, near a stop. Null when nothing close turns up. */
export async function locateNear(name: string, near: { lat: number; lon: number }, lang: string, maxKm = 80): Promise<{ lat: number; lon: number } | null> {
  const rows = await searchPlaces(name, lang, near);
  const hit = rows.find((r) => km(near.lat, near.lon, r.lat, r.lon) <= maxKm);
  return hit ? { lat: hit.lat, lon: hit.lon } : null;
}
