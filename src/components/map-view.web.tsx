import '@/leaflet.css';

import L from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { fonts } from '@/constants/theme';
import { addDays, fmtDate, legRanges, nightsBetween, parseDay } from '@/lib/dates';
import { defaultMode, km, locateNear } from '@/lib/geo';
import { legColor } from '@/lib/stop-colors';
import { useColors } from '@/lib/theme';
import { dayNumber } from './route-view';
import type { TripData, useTrip } from '@/lib/trip-data';
import type { Idea } from '@/lib/types';

import { PlaceSearch } from './place-search';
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

type Api = ReturnType<typeof useTrip>;

const pinHtml = (bg: string, fg: string, label: string, size = 28) =>
  `<div style="width:${size}px;height:${size}px;border-radius:${size / 2}px;background:${bg};color:${fg};border:3px solid #fff;box-shadow:0 2px 8px #0004;display:flex;align-items:center;justify-content:center;font:700 13px ${fonts.bodyBold},sans-serif;box-sizing:border-box">${label}</div>`;
const ideaHtml = (col: string) =>
  `<div style="width:20px;height:20px;border-radius:10px;background:#fffdf8;border:3px dashed ${col};box-shadow:0 1px 5px #0003;box-sizing:border-box"></div>`;

/** Finds spots for ideas (and planned places) that don't have one yet, gently: one lookup a second, a few per visit. */
function useAutoLocate(d: TripData, api: Api, lang: string) {
  const tried = useRef(new Set<string>());
  const waiting = d.ideas.filter((i) => !i.geo_tried).length;
  useEffect(() => {
    let live = true;
    const near = (legId: string | null) => d.legs.find((l) => l.id === legId && l.lat != null && l.lon != null);
    const ideas = d.ideas.filter((i) => i.lat == null && !i.geo_tried && near(i.leg_id) && !tried.current.has(i.id));
    const places = d.places.filter((p) => p.lat == null && near(p.leg_id) && !tried.current.has(p.id) && !d.ideas.some((i) => i.place_id === p.id && i.lat == null && !i.geo_tried));
    const queue: (() => Promise<void>)[] = [
      ...ideas.map((i) => async () => {
        tried.current.add(i.id);
        const l = near(i.leg_id)!;
        const g = await locateNear(i.title, { lat: l.lat!, lon: l.lon! }, lang).catch(() => undefined);
        if (g !== undefined && live) await api.setIdeaGeo(i, g);
      }),
      ...places.map((p) => async () => {
        tried.current.add(p.id);
        const l = near(p.leg_id)!;
        const g = await locateNear(p.name, { lat: l.lat!, lon: l.lon! }, lang).catch(() => null);
        if (g && live) await api.setPlaceGeo(p.id, g);
      }),
    ].slice(0, 60);
    (async () => {
      for (const job of queue) {
        if (!live) return;
        await job();
        await new Promise((r) => setTimeout(r, 600));
      }
    })();
    return () => { live = false; };
  }, [d.ideas.length, d.places.length, d.legs.map((l) => l.lat).join(), waiting]);
}

export function MapView({ d, api }: { d: TripData; api: Api }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const d0 = useRef(d); d0.current = d;
  const [day, setDay] = useState<number | null>(null); // null = whole trip
  const [showIdeas, setShowIdeas] = useState(true);
  useAutoLocate(d, api, i18n.language);

  const r = legRanges(d.trip.start_date, d.legs.map((l) => l.nights));
  const used = d.legs.reduce((s, l) => s + l.nights, 0);
  const total = Math.max(used, d.trip.end_date ? nightsBetween(d.trip.start_date, d.trip.end_date) : 0);
  const legAt = (k: number) => d.legs.findIndex((l, i) => k >= r[i].firstDay && k < r[i].firstDay + l.nights);
  // The last day is departure day (like on Days): it shows the last stop, and nothing can be planned on it.
  const isDeparture = day != null && total > 0 && day === total;
  const dayLeg = day != null ? (isDeparture ? d.legs[d.legs.length - 1] : d.legs[legAt(day)]) ?? null : null;
  const abs = (legId: string, di: number) => r[d.legs.findIndex((l) => l.id === legId)]?.firstDay + di;
  const valid = (p: { leg_id: string; day_index: number | null }) => {
    const leg = d.legs.find((l) => l.id === p.leg_id);
    return p.day_index != null && leg != null && p.day_index < leg.nights;
  };
  const dayPlaces = day == null ? [] : d.places.filter((p) => valid(p) && abs(p.leg_id, p.day_index!) === day).sort((a, b) => a.position - b.position);
  const openIdeas = d.ideas.filter((i) => !i.place_id && i.lat != null && i.lon != null
    && (day == null || (dayLeg && (i.leg_id === dayLeg.id || i.leg_id == null))));
  // Ideas we can look up (their stop is on the map): how many are done, and which ones we couldn't find.
  const findable = d.ideas.filter((i) => !i.place_id && d.legs.some((l) => l.id === i.leg_id && l.lat != null));
  const pending = findable.filter((i) => i.lat == null && !i.geo_tried);
  const looking = pending.length > 0;
  const lost = findable.filter((i) => i.lat == null && i.geo_tried);
  const [fixing, setFixing] = useState<string | null>(null);

  // Popup buttons call back into React through these refs, so they always see the latest trip.
  const act = useRef<(idea: Idea) => void>(() => {});
  act.current = (idea) => {
    if (day != null && dayLeg && !isDeparture) api.planIdeaOn(idea, dayLeg.id, day - r[d.legs.indexOf(dayLeg)].firstDay);
    else api.togglePlan(idea);
    map.current?.closePopup();
  };

  const legs = d.legs.filter((l) => l.lat != null && l.lon != null);
  const places = d.places.filter((p) => p.lat != null && p.lon != null);

  useEffect(() => {
    if (!el.current) return;
    if (!map.current) {
      // Leaflet focuses the map on press; without this the page jumps and the tap misses the pin.
      const box = el.current;
      box.focus = (o?: FocusOptions) => HTMLElement.prototype.focus.call(box, { ...o, preventScroll: true });
      map.current = L.map(el.current, { scrollWheelZoom: false });
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18, attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map.current);
      map.current.on('popupopen', (e) => {
        const b = e.popup.getElement()?.querySelector<HTMLButtonElement>('button[data-idea]');
        if (b) b.onclick = () => { const i = d0.current.ideas.find((x) => x.id === b.dataset.idea); if (i) act.current(i); };
      });
    }
    const m = map.current;
    const layer = L.layerGroup().addTo(m);
    const fit: L.LatLngExpression[] = [];

    if (day == null) {
      // Whole trip: every hop, every stop, every place with its day number.
      for (let i = 0; i < d.legs.length - 1; i++) {
        const a = d.legs[i], b = d.legs[i + 1];
        if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) continue;
        const seg = d.segments.find((s) => s.from_leg === a.id && s.to_leg === b.id);
        const mode = seg?.mode ?? defaultMode(a, b);
        const line = arc([a.lat, a.lon], [b.lat, b.lon], mode === 'flight' ? 0.2 : 0.12);
        const col = legColor(d.legs, b.id) ?? c.hero;
        L.polyline(line, mode === 'flight'
          ? { color: col, weight: 3, opacity: 0.9, dashArray: '2 8', lineCap: 'round' }
          : { color: col, weight: 4, opacity: 0.8 }).addTo(layer);
        if (km(a.lat, a.lon, b.lat, b.lon) < 1) continue;
        L.marker(line[Math.floor(line.length / 2)], {
          interactive: false,
          icon: L.divIcon({
            className: '', iconSize: [30, 30], iconAnchor: [15, 15],
            html: `<div style="width:30px;height:30px;border-radius:15px;background:#fff;border:2px solid ${col};display:flex;align-items:center;justify-content:center;font-size:15px;box-shadow:0 2px 6px #0003">${MODE_ICON[mode]}</div>`,
          }),
        }).addTo(layer);
      }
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
          zIndexOffset: 500,
          icon: L.divIcon({
            className: '', iconSize: [w, 32], iconAnchor: [w / 2, 16],
            html: `<div style="width:${w}px;height:32px;border-radius:16px;background:${s.color};color:#fff;border:3px solid #fff;box-shadow:0 2px 8px #0004;display:flex;align-items:center;justify-content:center;font:600 14px ${fonts.bodyBold},sans-serif;box-sizing:border-box">${label}</div>`,
          }),
        }).bindTooltip(esc(s.names.join(', '))).addTo(layer);
        fit.push([s.lat, s.lon]);
      });
      places.forEach((p) => {
        const col = legColor(d.legs, p.leg_id) ?? c.sage;
        const dn = valid(p) ? String(abs(p.leg_id, p.day_index!) + 1) : '';
        L.marker([p.lat!, p.lon!], {
          icon: L.divIcon({
            className: '', iconSize: [22, 22], iconAnchor: [11, 11],
            html: `<div style="width:22px;height:22px;border-radius:11px;background:#fff;border:3px solid ${col};color:${col};display:flex;align-items:center;justify-content:center;font:700 11px ${fonts.bodyBold},sans-serif;box-sizing:border-box">${dn}</div>`,
          }),
        }).bindTooltip(esc(dn ? `${p.name} · ${t('days.day', { n: dn })}` : p.name)).addTo(layer);
        fit.push([p.lat!, p.lon!]);
      });
    } else {
      // One day: that day's plans, numbered in order, joined by a dotted walk.
      const col = (dayLeg && legColor(d.legs, dayLeg.id)) ?? c.hero;
      const pts = dayPlaces.filter((p) => p.lat != null && p.lon != null);
      if (pts.length > 1) L.polyline(pts.map((p) => [p.lat!, p.lon!] as [number, number]), { color: col, weight: 4, opacity: 0.85, dashArray: '1 9', lineCap: 'round' }).addTo(layer);
      dayPlaces.forEach((p, k) => {
        if (p.lat == null || p.lon == null) return;
        L.marker([p.lat, p.lon], { zIndexOffset: 500, icon: L.divIcon({ className: '', iconSize: [30, 30], iconAnchor: [15, 15], html: pinHtml(col, '#fff', String(k + 1), 30) }) })
          .bindTooltip(esc(`${k + 1}. ${p.name}`)).addTo(layer);
        fit.push([p.lat, p.lon]);
      });
      if (dayLeg?.lat != null && dayLeg.lon != null) {
        L.marker([dayLeg.lat, dayLeg.lon], { interactive: false, icon: L.divIcon({ className: '', iconSize: [14, 14], iconAnchor: [7, 7], html: `<div style="width:14px;height:14px;border-radius:7px;background:${col};border:3px solid #fff;box-shadow:0 1px 4px #0004;box-sizing:border-box"></div>` }) }).addTo(layer);
        if (!fit.length) fit.push([dayLeg.lat, dayLeg.lon]);
      }
    }

    // Ideas not in the plan yet: hollow dashed pins. Tap one to add it.
    if (showIdeas) {
      const target = day != null && dayLeg ? t('map.addToDay', { n: day + 1 }) : t('map.addToPlan');
      openIdeas.forEach((i) => {
        const col = legColor(d.legs, i.leg_id) ?? c.mute;
        const canAdd = day != null ? !!dayLeg && !isDeparture : !!i.leg_id;
        const votes = d.votes.filter((v) => v.idea_id === i.id).length;
        const html = `<div style="font:14px ${fonts.body},sans-serif;min-width:170px"><div style="font:700 15px ${fonts.bodyBold},sans-serif;margin-bottom:2px">${esc(i.title)}</div>`
          + `<div style="color:#5c6a63;font-size:12px;margin-bottom:8px">${esc(t('map.ideaNotPlanned'))}${votes ? ` · ${esc(t('map.votes', { count: votes }))}` : ''}</div>`
          + (i.note ? `<div style="font-size:13px;margin-bottom:8px">${esc(i.note)}</div>` : '')
          + (canAdd ? `<button data-idea="${esc(i.id)}" style="all:unset;cursor:pointer;background:${c.accent};color:${c.accentInk};border-radius:16px;padding:7px 14px;font:700 13px ${fonts.bodyBold},sans-serif">+ ${esc(target)}</button>` : `<div style="font-size:12px;color:#5c6a63">${esc(t('map.pickDay'))}</div>`)
          + '</div>';
        L.marker([i.lat!, i.lon!], { icon: L.divIcon({ className: '', iconSize: [20, 20], iconAnchor: [10, 10], html: ideaHtml(col) }) })
          .bindTooltip(esc(i.title)).bindPopup(html, { closeButton: true }).addTo(layer);
        if (day != null) fit.push([i.lat!, i.lon!]);
      });
    }

    if (fit.length > 1) m.fitBounds(L.latLngBounds(fit), { padding: [40, 40], maxZoom: day == null ? 12 : 15 });
    else if (fit.length === 1) m.setView(fit[0], day == null ? 11 : 13);
    else m.setView([20, -40], 2);
    setTimeout(() => m.invalidateSize(), 50);
    return () => { layer.remove(); };
  }, [day, showIdeas, JSON.stringify(legs.map((l) => [l.id, l.lat, l.lon])), JSON.stringify(d.segments.map((s) => [s.from_leg, s.to_leg, s.mode])),
    JSON.stringify(places.map((p) => [p.id, p.lat, p.lon, p.day_index, p.position, p.leg_id])), JSON.stringify(d.legs.map((l) => [l.id, l.name, l.nights])),
    JSON.stringify(openIdeas.map((i) => [i.id, i.lat, i.lon, i.title, i.leg_id])), d.votes.length, d.trip.start_date, c.hero, i18n.language]);

  useEffect(() => () => { map.current?.remove(); map.current = null; }, []);

  const start = parseDay(d.trip.start_date);
  const chip = (on: boolean, label: string, onPress: () => void, key: string) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ borderRadius: 20, borderWidth: 1, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.hero : c.card, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' }}>
      <T variant="label" style={{ color: on ? c.heroInk : c.ink }}>{label}</T>
    </Pressable>
  );
  const ideaCount = d.ideas.filter((i) => !i.place_id && i.lat != null).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 2 }}>
        {chip(day == null, t('map.wholeTrip'), () => setDay(null), 'all')}
        {Array.from({ length: total > 0 ? total + 1 : 0 }, (_, k) => chip(day === k, `${k === total ? '🧳 ' : ''}${t('days.day', { n: k + 1 })}${d.trip.dates_set === false ? '' : ` · ${fmtDate(addDays(start, k), i18n.language)}`}`, () => setDay(k), String(k)))}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Pressable onPress={() => setShowIdeas(!showIdeas)} accessibilityRole="switch" accessibilityState={{ checked: showIdeas }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 }}>
          <View style={{ width: 38, height: 22, borderRadius: 11, backgroundColor: showIdeas ? c.sage : c.line, padding: 3, alignItems: showIdeas ? 'flex-end' : 'flex-start' }}>
            <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: '#fff' }} />
          </View>
          <T variant="label">{t('map.showIdeas', { count: ideaCount })}</T>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <div dangerouslySetInnerHTML={{ __html: ideaHtml(c.mute) }} />
          <T variant="small" style={{ color: c.mute }}>{t('map.legendIdea')}</T>
        </View>
        {looking && <T variant="small" style={{ color: c.mute }}>{t('map.locatingN', { done: findable.length - pending.length, total: findable.length })}</T>}
      </View>
      <div ref={el} style={{ height: 'min(62vh, 560px)', minHeight: 320, borderRadius: 18, overflow: 'hidden', border: `1px solid ${c.line}` }} />
      {legs.length === 0 && <Card><T style={{ color: c.mute }}>{t('map.noCoords')}</T></Card>}
      {!looking && lost.length > 0 && (
        <Card style={{ gap: 8 }}>
          <T variant="bold">{t('map.lostTitle', { count: lost.length })}</T>
          <T variant="small" style={{ color: c.mute }}>{t('map.lostHelp')}</T>
          {lost.map((i) => {
            const l = d.legs.find((x) => x.id === i.leg_id)!;
            return (
              <View key={i.id} style={{ gap: 6, paddingTop: 6, borderTopWidth: 1, borderTopColor: c.line }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>{i.title} <T variant="small" style={{ color: c.mute }}>· {l.name}</T></T>
                  <Pressable onPress={() => setFixing(fixing === i.id ? null : i.id)} accessibilityRole="button" style={{ minHeight: 32, justifyContent: 'center', paddingHorizontal: 8 }}>
                    <T variant="label" style={{ color: c.hero }}>{fixing === i.id ? t('common.cancel') : t('map.setSpot')}</T>
                  </Pressable>
                </View>
                {fixing === i.id && (
                  <PlaceSearch placeholder={t('map.setSpotPh', { place: l.name })} buttonLabel="✓" near={{ lat: l.lat!, lon: l.lon! }}
                    onPick={(g) => { if ('lat' in g) { api.setIdeaGeo(i, { lat: g.lat, lon: g.lon }); setFixing(null); } }} />
                )}
              </View>
            );
          })}
        </Card>
      )}
      {day != null && (
        <Card style={{ gap: 6 }}>
          <T variant="h3">{t('days.day', { n: day + 1 })}{dayLeg ? ` · ${dayLeg.name}` : ''}{isDeparture ? ` · ${t('days.departure')}` : ''}</T>
          {dayPlaces.length === 0 && <T variant="small" style={{ color: c.mute }}>{t('map.dayEmpty')}</T>}
          {dayPlaces.map((p, k) => (
            <View key={p.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: (dayLeg && legColor(d.legs, dayLeg.id)) ?? c.hero, alignItems: 'center', justifyContent: 'center' }}>
                <T variant="small" style={{ color: '#fff', fontFamily: fonts.bodyBold }}>{k + 1}</T>
              </View>
              <T style={{ flex: 1 }}>{p.name}</T>
              {p.lat == null && <T variant="small" style={{ color: c.mute }}>{t('map.noSpot')}</T>}
            </View>
          ))}
        </Card>
      )}
    </div>
  );
}
