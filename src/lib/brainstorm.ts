import { SUPABASE_KEY, SUPABASE_URL } from './config';
import { addDays, parseDay, toDay } from './dates';
import { supabase } from './supabase';
import type { Mode } from './types';

export type IdeaStop = {
  name: string; country: string; country_code: string; lat: number; lon: number; nights: number;
  arrive_by: 'start' | Mode; why: string; highlights: string[];
};
export type TripIdea = { title: string; pitch: string; cost_per_person: number; cost_note: string; flight_estimate?: string; best_time: string; stops: IdeaStop[] };
export type BrainstormInput = {
  people: number; length: string; when: string; avoid: string[]; flight_budget: string; budget: string; vibes: string[];
  from: string; where: string; notes: string; lang: string;
};

export type Progress = { thinking: string; text: string; searches?: string[]; sites?: string[] };

/** Calls one of our AI functions and reads its live progress stream. Throws an Error whose message is a short code (limit_free, limit, setup, busy, refused, failed). */
async function streamAI<T>(fn: string, body: unknown, onProgress?: (p: Progress) => void): Promise<T> {
  const { data: s } = await supabase.auth.getSession();
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/${fn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${s.session?.access_token ?? ''}` },
      body: JSON.stringify(body),
    });
  } catch { throw new Error('failed'); }
  if (!res.ok) {
    let code = 'failed';
    try { code = (await res.json()).error ?? code; } catch { /* keep 'failed' */ }
    throw new Error(code);
  }
  const prog: Progress = { thinking: '', text: '' };
  let result: T | null = null;
  let error: string | null = null;
  const handle = (line: string) => {
    if (!line.trim()) return;
    let ev: any;
    try { ev = JSON.parse(line); } catch { return; }
    if (ev.type === 'think') prog.thinking += ev.text;
    else if (ev.type === 'text') prog.text += ev.text;
    else if (ev.type === 'search') prog.searches = [...(prog.searches ?? []), String(ev.q)];
    else if (ev.type === 'sites') prog.sites = [...new Set([...(prog.sites ?? []), ...(ev.sites as string[])])];
    else if (ev.type === 'done') result = ev.data as T;
    else if (ev.type === 'error') error = ev.error;
    if (ev.type === 'think' || ev.type === 'text' || ev.type === 'search' || ev.type === 'sites') onProgress?.({ ...prog });
  };
  const reader = res.body?.getReader?.();
  if (reader) {
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) { handle(buf.slice(0, i)); buf = buf.slice(i + 1); }
    }
    handle(buf);
  } else {
    // No streaming support (older phones): read it all at once.
    (await res.text()).split('\n').forEach(handle);
  }
  if (error) throw new Error(error);
  if (!result) throw new Error('failed');
  return result;
}

/** Names the AI has started writing about so far (trip titles and stop names), for the live "considering…" line. */
export function namesSoFar(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/"(?:title|name)"\s*:\s*"((?:[^"\\]|\\.)*)"/g)) if (!out.includes(m[1])) out.push(m[1]);
  return out;
}

/** The last sentence or two of the AI's reasoning summary, for the live status line. */
export function latestThought(thinking: string): string {
  const parts = thinking.replace(/\*\*/g, '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const last = parts.at(-1) ?? '';
  return last.length > 160 ? `${last.slice(0, 157)}…` : last;
}

/** Asks the AI for 3 trip ideas. */
export async function brainstorm(input: BrainstormInput, onProgress?: (p: Progress) => void): Promise<TripIdea[]> {
  const data = await streamAI<{ ideas: TripIdea[] }>('brainstorm', input, onProgress);
  return data?.ideas ?? [];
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
const LIMITS = { free: { n: 3, days: 36500 }, premium: { n: 40, days: 30 }, plus: { n: 100, days: 30 } } as const;
export type Allowance = { plan: 'free' | 'premium' | 'plus'; left: number; limit: number };

/** How many brainstorms this person has left in the current window. */
export async function getAllowance(): Promise<Allowance | null> {
  const { data: ent, error: e1 } = await supabase.from('entitlements').select('plan').maybeSingle();
  if (e1) return null;
  const plan = ent?.plan === 'plus' ? 'plus' : ent?.plan === 'premium' ? 'premium' : 'free';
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
export type AiAnswer = { answer: string; suggestions: AiSuggestion[]; order: string[] };

/** Asks the AI a question about one trip. */
export async function askTrip(trip_id: string, question: string, where: 'route' | 'days' | 'ideas' | 'money', lang: string, onProgress?: (p: Progress) => void, caption?: string): Promise<AiAnswer> {
  const data = await streamAI<AiAnswer>('trip-ai', { trip_id, question, where, lang, ...(caption ? { caption } : {}) }, onProgress);
  return { answer: data?.answer ?? '', suggestions: data?.suggestions ?? [], order: data?.order ?? [] };
}

export type SavedIdea = { id: string; batch: string; idea: TripIdea; starred: boolean; created_at: string };

const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
  const r = (Math.random() * 16) | 0;
  return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
});

/** This person's recent brainstorm results (newest first), so they don't vanish when you leave the screen. */
export async function loadSavedIdeas(): Promise<SavedIdea[]> {
  const { data } = await supabase.from('brainstorm_ideas').select('*').order('created_at', { ascending: false }).limit(60);
  return (data ?? []) as SavedIdea[];
}

export async function saveBatch(ideas: TripIdea[]): Promise<SavedIdea[]> {
  const batch = uuid();
  const { data } = await supabase.from('brainstorm_ideas').insert(ideas.map((idea) => ({ batch, idea }))).select('*');
  return ((data ?? []) as SavedIdea[]);
}

export async function setStarred(id: string, starred: boolean) {
  await supabase.from('brainstorm_ideas').update({ starred }).eq('id', id);
}

export type BookOption = { title: string; provider: string; price_text: string; price_usd: number; details: string; why: string; url: string };
export type BookResult = { summary: string; options: BookOption[] };
export type BookInput = {
  trip_id: string; kind: 'flight' | 'stay'; from: string; to: string; start: string; end: string;
  round_trip: boolean; budget: string; notes: string; people: number; lang: string;
};

/** Premium: asks the AI to search the web for flights or stays. */
export async function findBookings(input: BookInput, onProgress?: (p: Progress) => void): Promise<BookResult> {
  const data = await streamAI<BookResult>('book-ai', input, onProgress);
  return { summary: data?.summary ?? '', options: data?.options ?? [] };
}

/** Plain search links anyone can use, filled in with the trip's places and dates. */
export function searchLinks(kind: 'flight' | 'stay', from: string, to: string, start: string, end: string, roundTrip: boolean, people: number) {
  const e = encodeURIComponent;
  if (kind === 'flight') {
    const q = `Flights from ${from || 'my city'} to ${to}${start ? ` on ${start}` : ''}${roundTrip && end ? ` through ${end}` : ''}${people > 1 ? ` for ${people} adults` : ''}`;
    return [{ name: 'Google Flights', url: `https://www.google.com/travel/flights?q=${e(q)}` }];
  }
  const dates = (a: string, b: string) => (start && end ? `${a}=${start}&${b}=${end}` : '');
  return [
    { name: 'Booking.com', url: `https://www.booking.com/searchresults.html?ss=${e(to)}&${dates('checkin', 'checkout')}&group_adults=${people}&no_rooms=1` },
    { name: 'Airbnb', url: `https://www.airbnb.com/s/${e(to)}/homes?${dates('checkin', 'checkout')}&adults=${people}` },
  ];
}
