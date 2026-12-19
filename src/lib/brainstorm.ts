import { FunctionsHttpError } from '@supabase/supabase-js';

import { addDays, parseDay, toDay } from './dates';
import { supabase } from './supabase';
import type { Mode } from './types';

export type IdeaStop = {
  name: string; country: string; country_code: string; lat: number; lon: number; nights: number;
  arrive_by: 'start' | Mode; why: string; highlights: string[];
};
export type TripIdea = { title: string; pitch: string; cost_per_person: number; cost_note: string; best_time: string; stops: IdeaStop[] };
export type BrainstormInput = {
  people: number; nights: number; when: string; budget: string; vibes: string[];
  from: string; where: string; notes: string; lang: string;
};

/** Asks the AI for 3 trip ideas. Throws an Error whose message is a short code (limit, setup, credits, busy, refused, failed). */
export async function brainstorm(input: BrainstormInput): Promise<TripIdea[]> {
  const { data, error } = await supabase.functions.invoke('brainstorm', { body: input });
  if (error) {
    let code = 'failed';
    if (error instanceof FunctionsHttpError) {
      try { code = (await error.context.json()).error ?? code; } catch { /* keep 'failed' */ }
    }
    throw new Error(code);
  }
  return (data?.ideas ?? []) as TripIdea[];
}

/** Turns an AI idea into a real trip: stops, travel between them, and each stop's highlights as ideas to vote on. */
export async function createTripFromIdea(idea: TripIdea, start: string, people: number): Promise<string> {
  const nights = idea.stops.reduce((s, x) => s + Math.max(1, x.nights), 0);
  const end = toDay(addDays(parseDay(start), nights));
  const t = await supabase.from('trips')
    .insert({ name: idea.title.slice(0, 120), start_date: start, end_date: end, party_size: people })
    .select('id').single();
  if (t.error) throw t.error;
  const trip_id = t.data.id as string;

  const legRows = idea.stops.map((s, i) => ({
    trip_id, position: i, name: s.name.slice(0, 120), country: s.country || null,
    country_code: /^[a-z]{2}$/.test(s.country_code?.toLowerCase() ?? '') ? s.country_code.toLowerCase() : null,
    lat: Number.isFinite(s.lat) ? s.lat : null, lon: Number.isFinite(s.lon) ? s.lon : null,
    nights: Math.max(1, s.nights),
  }));
  const l = await supabase.from('legs').insert(legRows).select('id,position').order('position');
  if (l.error) throw l.error;
  const legIds = [...l.data].sort((a, b) => a.position - b.position).map((x) => x.id as string);

  const segs = idea.stops.slice(1).map((s, i) => ({
    trip_id, from_leg: legIds[i], to_leg: legIds[i + 1], mode: (s.arrive_by === 'start' ? 'bus' : s.arrive_by) as Mode, hours: null,
  }));
  if (segs.length) {
    const r = await supabase.from('segments').insert(segs);
    if (r.error) throw r.error;
  }

  const ideas = idea.stops.flatMap((s, i) =>
    s.highlights.slice(0, 6).map((h) => ({ trip_id, leg_id: legIds[i], title: h.slice(0, 200) })));
  if (ideas.length) {
    const r = await supabase.from('ideas').insert(ideas);
    if (r.error) throw r.error;
  }
  return trip_id;
}

// Keep in step with LIMITS in supabase/functions/brainstorm/index.ts (the server is what enforces them).
const LIMITS = { free: { n: 3, days: 7 }, premium: { n: 30, days: 1 } } as const;
export type Allowance = { plan: 'free' | 'premium'; left: number; limit: number };

/** How many brainstorms this person has left in the current window. */
export async function getAllowance(): Promise<Allowance | null> {
  const { data: ent, error: e1 } = await supabase.from('entitlements').select('plan').maybeSingle();
  if (e1) return null;
  const plan = ent?.plan === 'premium' ? 'premium' : 'free';
  const lim = LIMITS[plan];
  const since = new Date(Date.now() - lim.days * 86400000).toISOString();
  const { count, error: e2 } = await supabase.from('ai_usage').select('id', { count: 'exact', head: true }).gte('created_at', since);
  if (e2) return null;
  return { plan, limit: lim.n, left: Math.max(0, lim.n - (count ?? 0)) };
}

export type AiSuggestion = {
  kind: 'stop' | 'idea'; title: string; note: string; stop_name: string; after_stop: string;
  country: string; country_code: string; lat: number; lon: number; nights: number;
};
export type AiAnswer = { answer: string; suggestions: AiSuggestion[] };

/** Asks the AI a question about one trip. Throws an Error whose message is a short code, like brainstorm(). */
export async function askTrip(trip_id: string, question: string, where: 'route' | 'days' | 'ideas', lang: string): Promise<AiAnswer> {
  const { data, error } = await supabase.functions.invoke('trip-ai', { body: { trip_id, question, where, lang } });
  if (error) {
    let code = 'failed';
    if (error instanceof FunctionsHttpError) {
      try { code = (await error.context.json()).error ?? code; } catch { /* keep 'failed' */ }
    }
    throw new Error(code);
  }
  return { answer: data?.answer ?? '', suggestions: data?.suggestions ?? [] };
}
