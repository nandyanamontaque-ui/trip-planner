import '@/leaflet.css';

import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { fonts } from '@/constants/theme';
import { defaultMode, km } from '@/lib/geo';
import { legColor } from '@/lib/stop-colors';
import { useColors } from '@/lib/theme';
import { dayNumber } from './route-view';
import type { TripData } from '@/lib/trip-data';

import { Card, T } from './ui';

const MODE_ICON = { flight: '✈️', bus: '🚌', car: '🚗', train: '🚆', ferry: '⛴️' } as const;

/** A gentle arc between two points, so flights read as flights. */
function arc(a: [number, number], b: [number, number], bend = 0.2): [number, number][] {
  const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dx = b[1] - a[1], dy = b[0] - a[0];
  const ctrl: [number, number] = [mid[0] + dx * bend, mid[1] - dy * bend];
  return Array.from({ length: 33 }, (_, i) => {
    const t = i / 32, u = 1 - t;
    return [u * u * a[0] + 2 * u * t * ctrl[0] + t * t * b[0], u * u * a[1] + 2 * u * t * ctrl[1] + t * t * b[1]];
  });
}

const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

export function MapView({ d }: { d: TripData }) {
  const { t } = useTranslation();
  const c = useColors();
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const legs = d.legs.filter((l) => l.lat != null && l.lon != null);
  const places = d.places.filter((p) => p.lat != null && p.lon != null);

  useEffect(() => {
    if (!el.current) return;
    if (!map.current) {
      map.current = L.map(el.current, { scrollWheelZoom: false });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18, attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map.current);
    }
    const m = map.current;
    const layer = L.layerGroup().addTo(m);
    const pts: L.LatLngExpression[] = legs.map((l) => [l.lat!, l.lon!]);
    // One line per hop, styled by how you travel, with a little icon in the middle.
    for (let i = 0; i < d.legs.length - 1; i++) {
      const a = d.legs[i], b = d.legs[i + 1];
      if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) continue;
      const seg = d.segments.find((s) => s.from_leg === a.id && s.to_leg === b.id);
      const mode = seg?.mode ?? defaultMode(a, b);
      const A: [number, number] = [a.lat, a.lon], B: [number, number] = [b.lat, b.lon];
      // Ground trips bend a little too, so there-and-back hops show as two lines instead of one.
      const line = arc(A, B, mode === 'flight' ? 0.2 : 0.12);
      const col = legColor(d.legs, b.id) ?? c.hero;
      L.polyline(line, mode === 'flight'
        ? { color: col, weight: 3, opacity: 0.9, dashArray: '2 8', lineCap: 'round' }
        : { color: col, weight: 4, opacity: 0.8 }).addTo(layer);
      if (km(a.lat, a.lon, b.lat, b.lon) < 1) continue;
      const mid = line[Math.floor(line.length / 2)];
      L.marker(mid, {
        interactive: false,
        icon: L.divIcon({
          className: '', iconSize: [30, 30], iconAnchor: [15, 15],
          html: `<div style="width:30px;height:30px;border-radius:15px;background:#fff;border:2px solid ${col};display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:0 2px 6px #0003">${MODE_ICON[mode]}</div>`,
        }),
      }).addTo(layer);
    }
    // Stops at the same spot (like coming back to a city) share one marker: "1 · 3".
    const spots = new Map<string, { lat: number; lon: number; nums: number[]; names: string[]; color: string }>();
    legs.forEach((l) => {
      const k = `${l.lat!.toFixed(3)},${l.lon!.toFixed(3)}`;
      const s = spots.get(k) ?? { lat: l.lat!, lon: l.lon!, nums: [], names: [], color: legColor(d.legs, l.id) ?? c.hero };
      s.nums.push(d.legs.indexOf(l) + 1); if (!s.names.includes(l.name)) s.names.push(l.name);
      spots.set(k, s);
    });
    spots.forEach((s) => {
      const label = s.nums.join(' · ');
      const w = Math.max(32, 14 + label.length * 8);
      L.marker([s.lat, s.lon], {
        icon: L.divIcon({
          className: '', iconSize: [w, 32], iconAnchor: [w / 2, 16],
          html: `<div style="width:${w}px;height:32px;border-radius:16px;background:${s.color};color:#fff;border:3px solid #fff;box-shadow:0 2px 8px #0004;display:flex;align-items:center;justify-content:center;font:600 14px ${fonts.bodyBold},sans-serif;box-sizing:border-box">${label}</div>`,
        }),
      }).bindTooltip(esc(s.names.join(', '))).addTo(layer);
    });
    // Places: a small pin in their stop's color, with the trip day on it when it has one.
    places.forEach((p) => {
      const col = legColor(d.legs, p.leg_id) ?? c.sage;
      const day = p.day_index != null && d.legs.some((l) => l.id === p.leg_id) ? String(dayNumber(d, p.leg_id, p.day_index)) : '';
      L.marker([p.lat!, p.lon!], {
        icon: L.divIcon({
          className: '', iconSize: [22, 22], iconAnchor: [11, 11],
          html: `<div style="width:22px;height:22px;border-radius:11px;background:#fff;border:3px solid ${col};color:${col};display:flex;align-items:center;justify-content:center;font:700 11px ${fonts.bodyBold},sans-serif;box-sizing:border-box">${day}</div>`,
        }),
      }).bindTooltip(esc(day ? `${p.name} · ${t('days.day', { n: day })}` : p.name)).addTo(layer);
    });
    const all = [...pts, ...places.map((p) => [p.lat!, p.lon!] as L.LatLngExpression)];
    if (all.length) m.fitBounds(L.latLngBounds(all), { padding: [40, 40], maxZoom: 12 });
    else m.setView([20, -40], 2);
    setTimeout(() => m.invalidateSize(), 50);
    return () => { layer.remove(); };
  }, [JSON.stringify(legs.map((l) => [l.id, l.lat, l.lon])), JSON.stringify(d.segments.map((s) => [s.from_leg, s.to_leg, s.mode])), JSON.stringify(places.map((p) => [p.id, p.lat, p.lon, p.day_index])), JSON.stringify(d.legs.map((l) => [l.id, l.name, l.nights])), c.hero]);

  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div ref={el} style={{ height: 'min(62vh, 560px)', minHeight: 320, borderRadius: 18, overflow: 'hidden', border: `1px solid ${c.line}` }} />
      {legs.length === 0 && <Card><T style={{ color: c.mute }}>{t('map.noCoords')}</T></Card>}
    </div>
  );
}
