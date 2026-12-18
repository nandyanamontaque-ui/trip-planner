import '@/leaflet.css';

import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { fonts } from '@/constants/theme';
import { useColors } from '@/lib/theme';
import type { TripData } from '@/lib/trip-data';

import { Card, T } from './ui';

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
    if (pts.length > 1) L.polyline(pts, { color: c.hero, weight: 4, opacity: 0.8, dashArray: '8 8' }).addTo(layer);
    legs.forEach((l) => {
      const n = d.legs.indexOf(l) + 1;
      L.marker([l.lat!, l.lon!], {
        icon: L.divIcon({
          className: '', iconSize: [32, 32], iconAnchor: [16, 16],
          html: `<div style="width:32px;height:32px;border-radius:16px;background:${c.hero};color:${c.heroInk};border:3px solid ${c.accent};display:flex;align-items:center;justify-content:center;font:600 14px ${fonts.bodyBold},sans-serif;box-sizing:border-box">${n}</div>`,
        }),
      }).bindTooltip(esc(l.name)).addTo(layer);
    });
    places.forEach((p) => {
      L.circleMarker([p.lat!, p.lon!], { radius: 7, color: c.hero, weight: 2, fillColor: c.sage, fillOpacity: 1 })
        .bindTooltip(esc(p.name)).addTo(layer);
    });
    const all = [...pts, ...places.map((p) => [p.lat!, p.lon!] as L.LatLngExpression)];
    if (all.length) m.fitBounds(L.latLngBounds(all), { padding: [40, 40], maxZoom: 12 });
    else m.setView([20, -40], 2);
    setTimeout(() => m.invalidateSize(), 50);
    return () => { layer.remove(); };
  }, [JSON.stringify(legs.map((l) => [l.id, l.lat, l.lon])), JSON.stringify(places.map((p) => [p.id, p.lat, p.lon])), c.hero]);

  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div ref={el} style={{ height: 'min(62vh, 560px)', minHeight: 320, borderRadius: 18, overflow: 'hidden', border: `1px solid ${c.line}` }} />
      {legs.length === 0 && <Card><T style={{ color: c.mute }}>{t('map.noCoords')}</T></Card>}
    </div>
  );
}
