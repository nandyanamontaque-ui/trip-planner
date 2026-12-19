import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

import i18n from 'i18next';

import { nightsBetween } from './dates';
import { searchCities } from './geo';
import { fetchRates, round, splitEven, type CatKey, type Expense, type ExpenseStatus, type Settlement, type Share } from './money';
import { supabase } from './supabase';
import type { Booking, BookingInput, Guest, GeoResult, Idea, InboundEmail, PlaceInfo, Leg, Member, Mode, Place, Segment, Trip, Vote } from './types';

export type TripData = {
  trip: Trip; legs: Leg[]; places: Place[]; segments: Segment[];
  members: Member[];
  /** Travelers who haven't joined yet (not claimed). */
  guests: Guest[];
  ideas: Idea[]; votes: Vote[]; bookings: Booking[]; me: string;
  expenses: Expense[]; shares: Share[]; settlements: Settlement[];
  /** The last few emails forwarded to the trip's inbox address. */
  inbox: InboundEmail[];
  /** Shared notes per day, by day index. */
  notes: Record<number, string>;
  /** Shared items (owner_id null) and this person's own. */
  packing: PackingItem[];
  /** Trip to-dos: shared ones and this person's own. */
  todos: Todo[];
  /** True when this is the copy saved on the device because the internet is down. */
  offline?: boolean;
};

export type Todo = {
  id: string; trip_id: string; owner_id: string | null; assignee_id: string | null; title: string;
  due_date: string | null; done: boolean; done_by: string | null; created_at: string;
};
export type TodoInput = { title: string; due_date: string | null; personal: boolean; assignee_id: string | null };

export type PackingItem = { id: string; trip_id: string; owner_id: string | null; label: string; done: boolean; created_at: string };

// The last copy of each trip is kept on the device so the itinerary still opens without internet.
const cacheKey = (id: string) => `sendera.trip.${id}`;

/** The real-place details worth saving with a place or idea. */
const info = (g: PlaceInfo & { address?: string | null }) => ({
  address: g.address ?? null, rating: g.rating ?? null, rating_count: g.rating_count ?? null, kind: g.kind ?? null, maps_url: g.maps_url ?? null, gplace: g.gplace ?? null, hours: g.hours ?? null,
});

/** Loads one trip with its stops, places and travel segments, and offers every edit as a function. */
export function useTrip(id: string) {
  const [data, setData] = useState<TripData | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Each load gets a number. An older load that finishes late (say, started before a save) is thrown away,
  // so it can't put stale titles or statuses back on screen.
  const seq = useRef(0);
  const load = useCallback(async () => {
    const mySeq = ++seq.current;
    const [t, l, p, s, m, i, v, b, u, ex, sh, st, ib, dn, pk, gs, td] = await Promise.all([
      supabase.from('trips').select('*').eq('id', id).single(),
      supabase.from('legs').select('*').eq('trip_id', id).order('position'),
      supabase.from('places').select('*').eq('trip_id', id).order('position'),
      supabase.from('segments').select('*').eq('trip_id', id),
      supabase.from('trip_members').select('user_id,role,profiles(display_name,avatar_url,pay_venmo,pay_cashapp,pay_paypal,pay_zelle,pay_applecash,pay_cash)').eq('trip_id', id).order('created_at'),
      supabase.from('ideas').select('*').eq('trip_id', id).order('created_at'),
      supabase.from('idea_votes').select('idea_id,user_id,trip_id,must').eq('trip_id', id),
      supabase.from('bookings').select('*').eq('trip_id', id).order('start_date', { nullsFirst: false }).order('start_time', { nullsFirst: true }),
      supabase.auth.getSession(),
      supabase.from('expenses').select('*').eq('trip_id', id).order('spent_on', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }),
      supabase.from('expense_shares').select('*').eq('trip_id', id),
      supabase.from('settlements').select('*').eq('trip_id', id).order('created_at', { ascending: false }),
      supabase.from('inbound_emails').select('*').eq('trip_id', id).order('created_at', { ascending: false }).limit(5),
      supabase.from('day_notes').select('day_index,body').eq('trip_id', id),
      supabase.from('packing_items').select('*').eq('trip_id', id).order('created_at'),
      supabase.from('trip_guests').select('*').eq('trip_id', id).is('claimed_by', null).order('created_at'),
      supabase.from('trip_todos').select('*').eq('trip_id', id).order('due_date', { nullsFirst: false }).order('created_at'),
    ]);
    if (mySeq !== seq.current) return;
    const err = t.error || l.error || p.error || s.error || m.error || i.error || v.error || b.error || ex.error || sh.error || st.error;
    if (err) {
      // No connection: fall back to the copy saved on this device.
      const saved = await AsyncStorage.getItem(cacheKey(id)).catch(() => null);
      if (saved) { setData({ guests: [], todos: [], ...JSON.parse(saved), offline: true }); setError(null); return; }
      setError(err.message); return;
    }
    setError(null);
    const next: TripData = {
      trip: t.data as Trip, legs: l.data as Leg[], places: p.data as Place[], segments: s.data as Segment[],
      members: m.data as unknown as Member[], guests: (gs.data ?? []) as Guest[], ideas: i.data as Idea[], votes: v.data as Vote[], bookings: b.data as Booking[],
      me: u.data.session?.user.id ?? '',
      expenses: (ex.data ?? []).map((e: any) => ({ ...e, amount: Number(e.amount), rate: Number(e.rate), status: e.status ?? 'paid' })),
      shares: (sh.data ?? []).map((x: any) => ({ ...x, amount: Number(x.amount) })),
      settlements: (st.data ?? []).map((x: any) => ({ ...x, amount: Number(x.amount) })),
      inbox: (ib.data ?? []) as InboundEmail[],
      notes: Object.fromEntries((dn.data ?? []).map((x: any) => [x.day_index, x.body])),
      packing: (pk.data ?? []) as PackingItem[],
      todos: (td.data ?? []) as Todo[],
    };
    setData(next);
    AsyncStorage.setItem(cacheKey(id), JSON.stringify(next)).catch(() => {});
  }, [id]);

  // Show the copy saved on this device right away, so opening a trip isn't a blank wait; the fresh load replaces it.
  useEffect(() => {
    AsyncStorage.getItem(cacheKey(id)).then((saved) => {
      if (saved) setData((cur) => cur ?? { guests: [], todos: [], ...JSON.parse(saved) });
    }).catch(() => {});
  }, [id]);
  useEffect(() => { load(); }, [load]);

  // Live updates: when anyone on the trip changes something, reload (batched so a burst of changes reloads once).
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const bump = () => { if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(load, 300); };
    const ch = supabase.channel(`trip:${id}:${Math.random().toString(36).slice(2, 8)}`);
    for (const table of ['legs', 'places', 'segments', 'ideas', 'idea_votes', 'trip_members', 'bookings', 'join_requests', 'expenses', 'expense_shares', 'settlements', 'inbound_emails', 'day_notes', 'packing_items', 'trip_guests', 'trip_todos']) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `trip_id=eq.${id}` }, bump);
    }
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'trips', filter: `id=eq.${id}` }, bump);
    ch.subscribe();
    return () => { if (timer.current) clearTimeout(timer.current); supabase.removeChannel(ch); };
  }, [id, load]);

  // Apply a change on screen right away, save it, then reload to stay in sync with the database.
  const run = useCallback(async (optimistic: ((d: TripData) => TripData) | null, save: () => PromiseLike<{ error: any }>) => {
    seq.current++; // anything already loading is now out of date
    if (optimistic) setData((d) => (d ? optimistic(d) : d));
    const { error } = await save();
    if (error) setError(error.message);
    await load();
  }, [load]);

  // Keep a booking's Money expense in step with its price, status and travelers.
  const syncBookingExpense = async (bookingId: string, b: BookingInput, linked?: Expense) => {
    const tripCur = data?.trip.currency ?? 'USD';
    const cur = b.price_currency || tripCur;
    let rate = 1;
    if (cur !== tripCur) {
      const rates = await fetchRates(tripCur);
      rate = rates?.[cur] ? Number(rates[cur].toPrecision(6)) : linked?.currency === cur ? linked.rate : 1;
    }
    const amount = round(Number(b.price), cur);
    const fields = {
      title: b.title.trim().slice(0, 200), amount, currency: cur, rate, spent_on: b.start_date,
      status: (b.status === 'planned' ? 'planned' : b.paid === 'paid' ? 'paid' : 'booked') as ExpenseStatus,
      category: (b.kind === 'flight' ? 'flight' : b.kind === 'stay' ? 'stay' : b.kind === 'transport' ? 'transport' : b.kind === 'activity' ? 'activity' : 'other') as CatKey,
    };
    if (linked) {
      const u = await supabase.from('expenses').update(fields).eq('id', linked.id);
      if (u.error) return u;
      // Same people as before, new amount.
      const old = (data?.shares ?? []).filter((x) => x.expense_id === linked.id);
      const whoOld = old.map((x) => x.user_id);
      let parts: Record<string, number>;
      if (linked.split === 'none' || !whoOld.length) parts = { [linked.paid_by]: amount };
      else if (linked.split === 'equal') parts = splitEven(amount, whoOld, cur);
      else {
        const was = old.reduce((x, y) => x + y.amount, 0) || 1;
        parts = Object.fromEntries(old.map((x) => [x.user_id, round((x.amount / was) * amount, cur)]));
        const fix = round(amount - Object.values(parts).reduce((x, y) => x + y, 0), cur);
        if (fix) parts[old[0].user_id] = round(parts[old[0].user_id] + fix, cur);
      }
      const del = await supabase.from('expense_shares').delete().eq('expense_id', linked.id);
      if (del.error) return del;
      return supabase.from('expense_shares').insert(Object.entries(parts).map(([user_id, a]) => ({ expense_id: linked.id, trip_id: id, user_id, amount: a })));
    }
    const me = data?.me ?? '';
    const who = b.travelers.length ? b.travelers : [me];
    const ins = await supabase.from('expenses').insert({ ...fields, trip_id: id, leg_id: null, paid_by: me, split: who.length > 1 ? 'equal' : 'none', notes: null, booking_id: bookingId }).select('id').single();
    if (ins.error) return ins;
    const parts = who.length > 1 ? splitEven(amount, who, cur) : { [me]: amount };
    return supabase.from('expense_shares').insert(Object.entries(parts).map(([user_id, a]) => ({ expense_id: ins.data.id, trip_id: id, user_id, amount: a })));
  };

  const api = {
    reload: load,
    saveDayNote: (day: number, body: string) =>
      run((d) => ({ ...d, notes: { ...d.notes, [day]: body } }),
        () => supabase.from('day_notes').upsert({ trip_id: id, day_index: day, body: body.slice(0, 2000), updated_at: new Date().toISOString() })),
    addPacking: (label: string, personal: boolean) =>
      run(null, () => supabase.from('packing_items').insert({ trip_id: id, label: label.trim().slice(0, 120), owner_id: personal ? data?.me ?? null : null })),
    togglePacking: (itemId: string, done: boolean) =>
      run((d) => ({ ...d, packing: d.packing.map((x) => (x.id === itemId ? { ...x, done } : x)) }), () => supabase.from('packing_items').update({ done }).eq('id', itemId)),
    addTodo: (x: TodoInput) =>
      run(null, () => supabase.from('trip_todos').insert({
        trip_id: id, title: x.title.trim().slice(0, 160), due_date: x.due_date || null,
        owner_id: x.personal ? data?.me ?? null : null, assignee_id: x.personal ? null : x.assignee_id,
      })),
    editTodo: (todoId: string, x: TodoInput) =>
      run((d) => ({ ...d, todos: d.todos.map((y) => (y.id === todoId ? { ...y, title: x.title.trim().slice(0, 160), due_date: x.due_date || null, assignee_id: x.personal ? null : x.assignee_id, owner_id: x.personal ? d.me : null } : y)) }),
        () => supabase.from('trip_todos').update({ title: x.title.trim().slice(0, 160), due_date: x.due_date || null, assignee_id: x.personal ? null : x.assignee_id, owner_id: x.personal ? data?.me ?? null : null }).eq('id', todoId)),
    toggleTodo: (todoId: string, done: boolean) =>
      run((d) => ({ ...d, todos: d.todos.map((y) => (y.id === todoId ? { ...y, done, done_by: done ? d.me : null } : y)) }),
        () => supabase.from('trip_todos').update({ done, done_by: done ? data?.me ?? null : null, done_at: done ? new Date().toISOString() : null }).eq('id', todoId)),
    removeTodo: (todoId: string) =>
      run((d) => ({ ...d, todos: d.todos.filter((y) => y.id !== todoId) }), () => supabase.from('trip_todos').delete().eq('id', todoId)),
    removePacking: (itemId: string) =>
      run((d) => ({ ...d, packing: d.packing.filter((x) => x.id !== itemId) }), () => supabase.from('packing_items').delete().eq('id', itemId)),
    renameTrip: (name: string) =>
      run((d) => ({ ...d, trip: { ...d.trip, name } }), () => supabase.from('trips').update({ name }).eq('id', id)),
    setDates: (start_date: string, end_date: string | null) => {
      if (end_date && end_date < start_date) end_date = start_date;
      return run((d) => ({ ...d, trip: { ...d.trip, start_date, end_date, dates_set: true } }), () => supabase.from('trips').update({ start_date, end_date, dates_set: true }).eq('id', id));
    },
    /** Back to "dates not set yet": stops keep their nights, but no calendar dates show anywhere. */
    clearDates: () =>
      run((d) => ({ ...d, trip: { ...d.trip, end_date: null, dates_set: false, rough_month: null } }),
        () => supabase.from('trips').update({ end_date: null, dates_set: false, rough_month: null }).eq('id', id)),
    addLeg: (g: GeoResult | { name: string }) => {
      const position = (data?.legs.at(-1)?.position ?? -1) + 1;
      // A new stop fills the nights the trip still has open (or 2 if the trip has no end date).
      const used = data?.legs.reduce((s, l) => s + l.nights, 0) ?? 0;
      const open = data?.trip.end_date ? nightsBetween(data.trip.start_date, data.trip.end_date) - used : 0;
      const nights = data?.trip.end_date ? Math.max(1, open) : 2;
      return run(null, async () => {
        // A typed-in stop still gets a spot on the map: use the best town or city match for its name.
        let hit: GeoResult | null = 'lat' in g ? g : null;
        if (!hit) hit = (await searchCities(g.name, i18n.language || 'en').catch(() => []))[0] ?? null;
        const row = hit
          ? { trip_id: id, position, name: g.name, country: hit.country as string | null, country_code: (hit as any).country_code ?? null, lat: hit.lat as number | null, lon: hit.lon as number | null, nights }
          : { trip_id: id, position, name: g.name, country: null, country_code: null, lat: null, lon: null, nights };
        return supabase.from('legs').insert(row);
      });
    },
    /** Adds a stop right after another one (or first when afterLegId is null). */
    insertLeg: (g: { name: string; country: string | null; country_code: string | null; lat: number | null; lon: number | null }, afterLegId: string | null, nights: number) =>
      run(null, async () => {
        const legs = data?.legs ?? [];
        const position = (legs.at(-1)?.position ?? -1) + 1;
        const r = await supabase.from('legs').insert({ trip_id: id, position, ...g, nights: Math.max(1, nights) }).select('id').single();
        if (r.error) return r;
        const ids = legs.map((l) => l.id);
        const at = afterLegId ? ids.indexOf(afterLegId) + 1 : 0;
        ids.splice(at < 0 ? ids.length : at, 0, r.data.id);
        return supabase.rpc('reorder_legs', { p_trip: id, p_ids: ids });
      }),
    setLegNote: (legId: string, body: string) =>
      run((d) => ({ ...d, legs: d.legs.map((l) => (l.id === legId ? { ...l, note: body || null } : l)) }),
        () => supabase.from('legs').update({ note: body ? body.slice(0, 2000) : null }).eq('id', legId)),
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
    /** Put the stops in this exact order (ids of every stop). */
    setLegOrder: (ids: string[]) =>
      run((d) => ({ ...d, legs: ids.map((x, i) => ({ ...d.legs.find((l) => l.id === x)!, position: i })) }),
        () => supabase.rpc('reorder_legs', { p_trip: id, p_ids: ids })),
    removeLeg: (legId: string) =>
      run((d) => ({ ...d, legs: d.legs.filter((l) => l.id !== legId) }), () => supabase.from('legs').delete().eq('id', legId)),
    addPlace: (legId: string, g: GeoResult | { name: string }, dayIndex: number | null = null) => {
      const position = (data?.places.filter((p) => p.leg_id === legId).at(-1)?.position ?? -1) + 1;
      const row = { trip_id: id, leg_id: legId, position, name: g.name, lat: 'lat' in g ? g.lat : null, lon: 'lat' in g ? g.lon : null, day_index: dayIndex, ...('lat' in g ? info(g) : {}) };
      return run(null, () => supabase.from('places').insert(row));
    },
    removePlace: (placeId: string) =>
      run((d) => ({ ...d, places: d.places.filter((p) => p.id !== placeId) }), () => supabase.from('places').delete().eq('id', placeId)),
    setPlaceDay: (placeId: string, day_index: number | null) =>
      run((d) => ({ ...d, places: d.places.map((p) => (p.id === placeId ? { ...p, day_index } : p)) }),
        () => supabase.from('places').update({ day_index }).eq('id', placeId)),
    setSegment: (from: string, to: string, patch: { mode?: Mode; hours?: number | null; note?: string | null }, current: { mode: Mode; hours: number | null; note?: string | null }) => {
      const note = patch.note !== undefined ? patch.note : current.note ?? null;
      const next = { trip_id: id, from_leg: from, to_leg: to, mode: patch.mode ?? current.mode, hours: patch.hours !== undefined ? patch.hours : current.hours, note: note ? note.slice(0, 2000) : null };
      return run((d) => {
        const rest = d.segments.filter((s) => !(s.from_leg === from && s.to_leg === to));
        return { ...d, segments: [...rest, { id: 'tmp', ...next } as Segment] };
      }, () => supabase.from('segments').upsert(next, { onConflict: 'from_leg,to_leg' }));
    },
    addIdea: (idea: { title: string; leg_id: string | null; note: string; link: string; lat?: number | null; lon?: number | null; tags?: string[] } & PlaceInfo) =>
      run(null, async () => {
        const r = await supabase.from('ideas').insert({ trip_id: id, ...idea, note: idea.note || null, link: idea.link || null, geo_tried: idea.lat != null }).select('id').single();
        if (r.error) return r;
        return supabase.from('idea_votes').insert({ idea_id: r.data.id, trip_id: id });
      }),
    /** Change an idea's name, note, link or stop. A stop change also moves it on the map (it gets looked up again). */
    editIdea: (ideaId: string, ch: { title: string; note: string; link: string; leg_id: string | null; tags: string[] }) => {
      const old = data?.ideas.find((x) => x.id === ideaId);
      const moved = !!old && old.leg_id !== ch.leg_id;
      const row = { title: ch.title.trim(), note: ch.note.trim() || null, link: ch.link.trim() || null, leg_id: ch.leg_id, tags: ch.tags,
        ...(moved ? { lat: null, lon: null, geo_tried: false } : {}) };
      return run((d) => ({ ...d, ideas: d.ideas.map((x) => (x.id === ideaId ? { ...x, ...row } : x)) }),
        () => supabase.from('ideas').update(row).eq('id', ideaId));
    },
    removeIdea: (ideaId: string) =>
      run((d) => ({ ...d, ideas: d.ideas.filter((x) => x.id !== ideaId) }), () => supabase.from('ideas').delete().eq('id', ideaId)),
    toggleVote: (ideaId: string) => {
      const me = data?.me ?? '';
      const mine = data?.votes.find((v) => v.idea_id === ideaId && v.user_id === me);
      return run(
        (d) => ({ ...d, votes: mine ? d.votes.filter((v) => v !== mine) : [...d.votes, { idea_id: ideaId, user_id: me, trip_id: id, must: false }] }),
        () => (mine ? supabase.from('idea_votes').delete().eq('idea_id', ideaId).eq('user_id', me) : supabase.from('idea_votes').insert({ idea_id: ideaId, trip_id: id })),
      );
    },
    /** Returns false when the person already has 3 must-dos. */
    toggleMust: async (ideaId: string) => {
      const me = data?.me ?? '';
      const mine = data?.votes.find((v) => v.idea_id === ideaId && v.user_id === me);
      const musts = data?.votes.filter((v) => v.user_id === me && v.must).length ?? 0;
      if (!mine?.must && musts >= 3) return false;
      await run(
        (d) => ({ ...d, votes: [...d.votes.filter((v) => v !== mine), { idea_id: ideaId, user_id: me, trip_id: id, must: !mine?.must }] }),
        () => supabase.from('idea_votes').upsert({ idea_id: ideaId, user_id: me, trip_id: id, must: !mine?.must }, { onConflict: 'idea_id,user_id' }),
      );
      return true;
    },
    /** Puts an idea into its stop's places (or takes it out). Needs a stop. */
    togglePlan: (idea: Idea) =>
      run(null, async () => {
        if (idea.place_id) return supabase.from('places').delete().eq('id', idea.place_id);
        if (!idea.leg_id) return { error: null };
        const position = (data?.places.filter((p) => p.leg_id === idea.leg_id).at(-1)?.position ?? -1) + 1;
        const r = await supabase.from('places').insert({ trip_id: id, leg_id: idea.leg_id, name: idea.title, note: idea.note, position, lat: idea.lat ?? null, lon: idea.lon ?? null, ...info(idea) }).select('id').single();
        if (r.error) return r;
        return supabase.from('ideas').update({ place_id: r.data.id }).eq('id', idea.id);
      }),
    /** Puts an idea straight onto a day of a stop (from the map). */
    planIdeaOn: (idea: Idea, legId: string, dayIndex: number) =>
      run(null, async () => {
        if (idea.place_id) return supabase.from('places').update({ leg_id: legId, day_index: dayIndex }).eq('id', idea.place_id);
        const position = (data?.places.filter((p) => p.leg_id === legId).at(-1)?.position ?? -1) + 1;
        const r = await supabase.from('places').insert({ trip_id: id, leg_id: legId, name: idea.title, note: idea.note, position, day_index: dayIndex, lat: idea.lat ?? null, lon: idea.lon ?? null, ...info(idea) }).select('id').single();
        if (r.error) return r;
        return supabase.from('ideas').update({ place_id: r.data.id, leg_id: idea.leg_id ?? legId }).eq('id', idea.id);
      }),
    /** Saves where an idea is (or that we looked and found nothing). Copies it to its plan entry too. */
    setIdeaGeo: (idea: Idea, g: { lat: number; lon: number } | null) =>
      run((d) => ({
        ...d,
        ideas: d.ideas.map((x) => (x.id === idea.id ? { ...x, geo_tried: true, lat: g?.lat ?? x.lat, lon: g?.lon ?? x.lon } : x)),
        places: g ? d.places.map((p) => (p.id === idea.place_id && p.lat == null ? { ...p, lat: g.lat, lon: g.lon } : p)) : d.places,
      }), async () => {
        const r = await supabase.from('ideas').update(g ? { lat: g.lat, lon: g.lon, geo_tried: true } : { geo_tried: true }).eq('id', idea.id);
        if (r.error || !g || !idea.place_id) return r;
        return supabase.from('places').update({ lat: g.lat, lon: g.lon }).eq('id', idea.place_id).is('lat', null);
      }),
    setPlaceGeo: (placeId: string, g: { lat: number; lon: number }) =>
      run((d) => ({ ...d, places: d.places.map((p) => (p.id === placeId ? { ...p, lat: g.lat, lon: g.lon } : p)) }),
        () => supabase.from('places').update({ lat: g.lat, lon: g.lon }).eq('id', placeId)),
    setPartySize: (n: number) => {
      const party_size = Math.max(1, Math.min(200, Math.round(n)));
      return run((d) => ({ ...d, trip: { ...d.trip, party_size } }), () => supabase.from('trips').update({ party_size }).eq('id', id));
    },
    /** Saves a booking. With a price, it can also add (or keep in step) a Money expense for it. */
    saveBooking: (b: BookingInput, bookingId?: string, toMoney = false) => {
      const row = { ...b, title: b.title.trim() };
      return run(bookingId ? (d) => ({ ...d, bookings: d.bookings.map((x) => (x.id === bookingId ? { ...x, ...row } : x)) }) : null, async () => {
        const r = bookingId
          ? await supabase.from('bookings').update({ ...row, status: row.status ?? 'confirmed', updated_at: new Date().toISOString() }).eq('id', bookingId).select('id').single()
          : await supabase.from('bookings').insert({ ...row, trip_id: id }).select('id').single();
        if (r.error) return r;
        const linked = data?.expenses.find((e) => e.booking_id === r.data.id);
        if (row.price == null || row.return_of || (!linked && !toMoney)) return { error: null };
        return syncBookingExpense(r.data.id as string, row, linked);
      });
    },
    /** An imported booking looks right: it stops asking to be checked. */
    confirmBooking: (bookingId: string) =>
      run((d) => ({ ...d, bookings: d.bookings.map((x) => (x.id === bookingId ? { ...x, status: 'confirmed' as const } : x)) }),
        () => supabase.from('bookings').update({ status: 'confirmed', updated_at: new Date().toISOString() }).eq('id', bookingId)),
    removeBooking: (bookingId: string) =>
      run((d) => ({ ...d, bookings: d.bookings.filter((x) => x.id !== bookingId) }), () => supabase.from('bookings').delete().eq('id', bookingId)),
    setJoinMode: (join_mode: 'open' | 'approve' | 'off') =>
      run((d) => ({ ...d, trip: { ...d.trip, join_mode } }), () => supabase.from('trips').update({ join_mode }).eq('id', id)),
    /** A new invite link: the old one stops working. */
    resetInvite: () => {
      const rand = globalThis.crypto?.randomUUID?.() ?? Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
      const invite_code = rand.replace(/-/g, '').slice(0, 10);
      return run((d) => ({ ...d, trip: { ...d.trip, invite_code } }), () => supabase.from('trips').update({ invite_code }).eq('id', id));
    },
    removeMember: (userId: string) =>
      run((d) => ({ ...d, members: d.members.filter((m) => m.user_id !== userId) }),
        () => supabase.from('trip_members').delete().eq('trip_id', id).eq('user_id', userId)),
    joinRequests: async (): Promise<{ user_id: string; display_name: string | null }[]> => {
      const { data: r } = await supabase.rpc('trip_join_requests', { p_trip: id });
      return (r as any[]) ?? [];
    },
    approveJoin: (userId: string) => run(null, () => supabase.rpc('approve_join', { p_trip: id, p_user: userId })),
    declineJoin: (userId: string) => run(null, () => supabase.from('join_requests').delete().eq('trip_id', id).eq('user_id', userId)),
    addGuest: (name: string) =>
      run(null, () => supabase.from('trip_guests').insert({ trip_id: id, name: name.trim().slice(0, 60) })),
    removeGuest: (gid: string) =>
      run((d) => ({ ...d, guests: d.guests.filter((g) => g.id !== gid) }), () => supabase.from('trip_guests').delete().eq('id', gid)),
    /** "That's me": the guest's splits, payments and bookings move to this account. */
    claimGuest: (gid: string) =>
      run((d) => ({ ...d, guests: d.guests.filter((g) => g.id !== gid) }), () => supabase.rpc('claim_guest', { g: gid })),
    setCover: (cover_url: string | null, cover_credit: string | null) =>
      run((d) => ({ ...d, trip: { ...d.trip, cover_url, cover_credit } }), () => supabase.from('trips').update({ cover_url, cover_credit }).eq('id', id)),
    setBudget: (budget: number | null, budget_split: Record<string, number> | null = null) =>
      run((d) => ({ ...d, trip: { ...d.trip, budget, budget_split } }), () => supabase.from('trips').update({ budget, budget_split }).eq('id', id)),
    setCurrency: (currency: string) =>
      run((d) => ({ ...d, trip: { ...d.trip, currency } }), () => supabase.from('trips').update({ currency }).eq('id', id)),
    /** Saves an expense and everyone's part of it (replacing the old parts when editing). */
    saveExpense: (e: Omit<Expense, 'id' | 'trip_id' | 'created_by' | 'created_at'>, parts: Record<string, number>, expenseId?: string) =>
      run(expenseId ? (d) => ({ ...d, expenses: d.expenses.map((x) => (x.id === expenseId ? { ...x, ...e, title: e.title.trim() } : x)),
        shares: [...d.shares.filter((x) => x.expense_id !== expenseId), ...Object.entries(parts).filter(([, a]) => a > 0).map(([user_id, amount]) => ({ expense_id: expenseId, trip_id: id, user_id, amount }) as any)] }) : null, async () => {
        const row = { ...e, title: e.title.trim(), trip_id: id };
        const r = expenseId
          ? await supabase.from('expenses').update(row).eq('id', expenseId).select('id').single()
          : await supabase.from('expenses').insert(row).select('id').single();
        if (r.error) return r;
        const eid = r.data.id as string;
        // An expense made from a booking keeps the booking's price in step.
        const bid = expenseId ? data?.expenses.find((x) => x.id === expenseId)?.booking_id : null;
        if (bid) {
          const bu = await supabase.from('bookings').update({ price: row.amount, price_currency: row.currency, paid: row.status === 'paid' ? 'paid' : 'unpaid' }).eq('id', bid);
          if (bu.error) return bu;
        }
        if (expenseId) { const del = await supabase.from('expense_shares').delete().eq('expense_id', eid); if (del.error) return del; }
        const rows = Object.entries(parts).filter(([, a]) => a > 0).map(([user_id, amount]) => ({ expense_id: eid, trip_id: id, user_id, amount }));
        return rows.length ? supabase.from('expense_shares').insert(rows) : { error: null };
      }),
    removeExpense: (expenseId: string) =>
      run((d) => ({ ...d, expenses: d.expenses.filter((x) => x.id !== expenseId) }), () => supabase.from('expenses').delete().eq('id', expenseId)),
    recordSettlement: (s: { from_user: string; to_user: string; amount: number; currency: string; method: Settlement['method'] }) =>
      run(null, () => supabase.from('settlements').insert({ ...s, trip_id: id })),
    confirmSettlement: (sid: string) =>
      run((d) => ({ ...d, settlements: d.settlements.map((x) => (x.id === sid ? { ...x, status: 'confirmed' as const } : x)) }),
        () => supabase.from('settlements').update({ status: 'confirmed' }).eq('id', sid)),
    removeSettlement: (sid: string) =>
      run((d) => ({ ...d, settlements: d.settlements.filter((x) => x.id !== sid) }), () => supabase.from('settlements').delete().eq('id', sid)),
    savePayHandles: (h: Partial<Record<'pay_venmo' | 'pay_cashapp' | 'pay_paypal' | 'pay_zelle' | 'pay_applecash', string | null> & { pay_cash: boolean }>) =>
      run(null, () => supabase.from('profiles').update(h).eq('id', data?.me ?? '')),
    /** Leave the trip. An owner hands it to the next person (or heir), who keeps everything. */
    leaveTrip: (heir?: string) => supabase.rpc('leave_trip', { p_trip: id, p_heir: heir ?? null }),
  };

  return { data, error, ...api };
}
