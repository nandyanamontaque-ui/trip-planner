// Bucket list experiences ("Skydive", "Cooking class in Italy"). Countries you want to visit stay in wish_countries.
import { COUNTRIES } from './countries';
import { codeFromName } from './flags';
import { supabase } from './supabase';
import type { Leg } from './types';

export const VIBES = ['adventure', 'food', 'nature', 'culture', 'celebration', 'chill'] as const;
export type Vibe = (typeof VIBES)[number];
export const VIBE_ICON: Record<Vibe, string> = { adventure: '🪂', food: '🍝', nature: '🌿', culture: '🏛️', celebration: '🎉', chill: '🌴' };

export type BucketItem = {
  id: string; user_id: string; title: string; place: string | null; country_code: string | null; vibe: Vibe | null;
  private: boolean; done: boolean; done_at: string | null; done_trip_id: string | null; created_at: string;
};
export type BucketInput = { title: string; place: string | null; vibe: Vibe | null; private: boolean };

const COLS = 'id,user_id,title,place,country_code,vibe,private,done,done_at,done_trip_id,created_at';
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Finds a country named in free text: "Italy", "Rome, Italy", "Japón". */
export function countryIn(text: string | null | undefined): string | null {
  if (!text?.trim()) return null;
  const f = ` ${fold(text).replace(/[^a-z ]/g, ' ')} `;
  let best: { code: string; len: number } | null = null;
  for (const c of COUNTRIES) {
    for (const n of [c.en, c.es]) {
      const k = fold(n);
      if (k.length > 3 && f.includes(` ${k} `) && (!best || k.length > best.len)) best = { code: c.code, len: k.length };
    }
  }
  return best?.code ?? null;
}

export async function loadBucket(userId: string): Promise<BucketItem[]> {
  const { data } = await supabase.from('bucket_items').select(COLS).eq('user_id', userId).order('created_at');
  return (data ?? []) as BucketItem[];
}

/** Shared (not "just for me") items of several people, e.g. everyone on a trip. RLS hides private ones. */
export async function loadBucketsOf(userIds: string[]): Promise<BucketItem[]> {
  if (!userIds.length) return [];
  const { data } = await supabase.from('bucket_items').select(COLS).in('user_id', userIds).eq('done', false);
  return (data ?? []) as BucketItem[];
}

export async function addBucket(x: BucketInput) {
  const place = x.place?.trim() || null;
  return supabase.from('bucket_items').insert({
    title: x.title.trim(), place, vibe: x.vibe, private: x.private,
    country_code: countryIn(place) ?? countryIn(x.title),
  }).select(COLS).single();
}

export const updateBucket = (id: string, patch: Partial<Pick<BucketItem, 'done' | 'done_at' | 'done_trip_id' | 'private'>>) =>
  supabase.from('bucket_items').update(patch).eq('id', id);
export const removeBucket = (id: string) => supabase.from('bucket_items').delete().eq('id', id);

/** Country codes a trip visits. */
export const tripCountries = (legs: Pick<Leg, 'country' | 'country_code'>[]) =>
  [...new Set(legs.map((l) => l.country_code ?? (l.country ? codeFromName(l.country) : null)).filter(Boolean) as string[])];

const STOP = new Set(['want', 'some', 'take', 'with', 'from', 'into', 'have', 'like', 'once', 'that', 'this', 'class', 'trip', 'visit', 'quiero', 'para', 'una', 'unos']);
const words = (s: string) => new Set(fold(s).replace(/[^a-z ]/g, ' ').split(' ').filter((w) => w.length > 3 && !STOP.has(w)).map((w) => w.replace(/(ing|es|e|s)$/, '')));

/** Do two bucket list items describe the same dream? ("Skydive" ~ "Go skydiving in Switzerland") */
export function sameDream(a: string, b: string) {
  const A = words(a), B = words(b);
  for (const w of A) if (B.has(w)) return true;
  return false;
}
