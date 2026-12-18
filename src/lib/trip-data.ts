import { useCallback, useEffect, useState } from 'react';

import { nightsBetween } from './dates';
import { supabase } from './supabase';
import type { GeoResult, Leg, Mode, Place, Segment, Trip } from './types';

export type TripData = { trip: Trip; legs: Leg[]; places: Place[]; segments: Segment[] };

/** Loads one trip with its stops, places and travel segments, and offers every edit as a function. */
export function useTrip(id: string) {
  const [data, setData] = useState<TripData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [t, l, p, s] = await Promise.all([
      supabase.from('trips').select('*').eq('id', id).single(),
      supabase.from('legs').select('*').eq('trip_id', id).order('position'),
      supabase.from('places').select('*').eq('trip_id', id).order('position'),
      supabase.from('segments').select('*').eq('trip_id', id),
    ]);
    const err = t.error || l.error || p.error || s.error;
    if (err) { setError(err.message); return; }
    setError(null);
    setData({ trip: t.data as Trip, legs: l.data as Leg[], places: p.data as Place[], segments: s.data as Segment[] });
  }, [id]);

  useEffect(() => { load(); }, [load]);

  // Apply a change on screen right away, save it, then reload to stay in sync with the database.
  const run = useCallback(async (optimistic: ((d: TripData) => TripData) | null, save: () => PromiseLike<{ error: any }>) => {
    if (optimistic) setData((d) => (d ? optimistic(d) : d));
    const { error } = await save();
    if (error) setError(error.message);
    await load();
  }, [load]);

  const api = {
    reload: load,
    renameTrip: (name: string) =>
      run((d) => ({ ...d, trip: { ...d.trip, name } }), () => supabase.from('trips').update({ name }).eq('id', id)),
    setDates: (start_date: string, end_date: string | null) => {
      if (end_date && end_date < start_date) end_date = start_date;
      return run((d) => ({ ...d, trip: { ...d.trip, start_date, end_date } }), () => supabase.from('trips').update({ start_date, end_date }).eq('id', id));
    },
    addLeg: (g: GeoResult | { name: string }) => {
      const position = (data?.legs.at(-1)?.position ?? -1) + 1;
      // A new stop fills the nights the trip still has open (or 2 if the trip has no end date).
      const used = data?.legs.reduce((s, l) => s + l.nights, 0) ?? 0;
      const open = data?.trip.end_date ? nightsBetween(data.trip.start_date, data.trip.end_date) - used : 0;
      const nights = data?.trip.end_date ? Math.max(1, open) : 2;
      const row = 'lat' in g
        ? { trip_id: id, position, name: g.name, country: g.country as string | null, lat: g.lat as number | null, lon: g.lon as number | null, nights }
        : { trip_id: id, position, name: g.name, country: null, lat: null, lon: null, nights };
      return run(null, () => supabase.from('legs').insert(row));
    },
    setNights: (legId: string, nights: number) =>
      run((d) => ({ ...d, legs: d.legs.map((l) => (l.id === legId ? { ...l, nights } : l)) }),
        () => supabase.from('legs').update({ nights }).eq('id', legId)),
    moveLeg: (from: number, to: number) => {
      if (!data || to < 0 || to >= data.legs.length) return Promise.resolve();
      const legs = [...data.legs];
      const [x] = legs.splice(from, 1);
      legs.splice(to, 0, x);
      return run((d) => ({ ...d, legs: legs.map((l, i) => ({ ...l, position: i })) }),
        () => supabase.rpc('reorder_legs', { p_trip: id, p_ids: legs.map((l) => l.id) }));
    },
    removeLeg: (legId: string) =>
      run((d) => ({ ...d, legs: d.legs.filter((l) => l.id !== legId) }), () => supabase.from('legs').delete().eq('id', legId)),
    addPlace: (legId: string, g: GeoResult | { name: string }) => {
      const position = (data?.places.filter((p) => p.leg_id === legId).at(-1)?.position ?? -1) + 1;
      const row = { trip_id: id, leg_id: legId, position, name: g.name, lat: 'lat' in g ? g.lat : null, lon: 'lat' in g ? g.lon : null };
      return run(null, () => supabase.from('places').insert(row));
    },
    removePlace: (placeId: string) =>
      run((d) => ({ ...d, places: d.places.filter((p) => p.id !== placeId) }), () => supabase.from('places').delete().eq('id', placeId)),
    setPlaceDay: (placeId: string, day_index: number | null) =>
      run((d) => ({ ...d, places: d.places.map((p) => (p.id === placeId ? { ...p, day_index } : p)) }),
        () => supabase.from('places').update({ day_index }).eq('id', placeId)),
    setSegment: (from: string, to: string, patch: { mode?: Mode; hours?: number | null }, current: { mode: Mode; hours: number | null }) => {
      const next = { trip_id: id, from_leg: from, to_leg: to, mode: patch.mode ?? current.mode, hours: patch.hours !== undefined ? patch.hours : current.hours };
      return run((d) => {
        const rest = d.segments.filter((s) => !(s.from_leg === from && s.to_leg === to));
        return { ...d, segments: [...rest, { id: 'tmp', ...next } as Segment] };
      }, () => supabase.from('segments').upsert(next, { onConflict: 'from_leg,to_leg' }));
    },
  };

  return { data, error, ...api };
}
