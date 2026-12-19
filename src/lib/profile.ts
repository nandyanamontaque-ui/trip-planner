import * as ImagePicker from 'expo-image-picker';

import { supabase } from './supabase';
import { today } from './dates';

export type TravelProfile = {
  id: string; display_name: string | null; username: string | null; avatar_url: string | null; bio: string | null; home_country: string | null; onboarded: boolean; map_color?: string | null;
};

const COLS = 'id,display_name,username,avatar_url,bio,home_country,onboarded,map_color';

/** A profile and its countries. Works for me and for anyone I share a trip with (Row Level Security decides). */
export async function loadProfile(id: string) {
  const [p, v, w] = await Promise.all([
    supabase.from('profiles').select(COLS).eq('id', id).maybeSingle(),
    supabase.from('visited_countries').select('country_code').eq('user_id', id),
    supabase.from('wish_countries').select('country_code').eq('user_id', id),
  ]);
  if (p.error || !p.data) return null;
  return {
    profile: p.data as TravelProfile,
    countries: (v.data ?? []).map((r) => r.country_code as string).sort(),
    wishes: (w.data ?? []).map((r) => r.country_code as string).sort(),
  };
}

export async function saveProfile(id: string, patch: Partial<Omit<TravelProfile, 'id'>>) {
  return supabase.from('profiles').update(patch).eq('id', id);
}

export async function setVisited(code: string, on: boolean) {
  return on
    ? supabase.from('visited_countries').upsert({ country_code: code }, { onConflict: 'user_id,country_code', ignoreDuplicates: true })
    : supabase.from('visited_countries').delete().eq('country_code', code);
}

/** Bucket list: countries you want to go to. */
export async function setWish(code: string, on: boolean) {
  return on
    ? supabase.from('wish_countries').upsert({ country_code: code }, { onConflict: 'user_id,country_code', ignoreDuplicates: true })
    : supabase.from('wish_countries').delete().eq('country_code', code);
}

/** Colors people can pick for their map. The first is the default. */
export const MAP_COLORS = ['#2f5d4a', '#e0679a', '#e9825f', '#16324a', '#8a63c9', '#2a9d8f', '#c9971c'] as const;
/** The bucket-list color that stands out next to a map color. */
export const wishColorFor = (color: string) => (['#e9825f', '#e0679a', '#c9971c'].includes(color) ? '#4f86c6' : '#e9825f');

/** Countries from trips that already happened, to suggest when picking places you've been. */
export async function pastTripCountries(): Promise<string[]> {
  const { data } = await supabase.from('trips').select('start_date,end_date,dates_set,legs(country_code)').lt('start_date', today());
  const out = new Set<string>();
  for (const t of (data ?? []) as { end_date: string | null; start_date: string; dates_set?: boolean; legs: { country_code: string | null }[] }[]) {
    if (t.dates_set === false || (t.end_date ?? t.start_date) >= today()) continue;
    for (const l of t.legs ?? []) if (l.country_code) out.add(l.country_code.toLowerCase());
  }
  return [...out];
}

/** Trips we're both on. */
export async function tripsTogether(otherId: string) {
  const { data } = await supabase.from('trip_members').select('trip_id,trips(name)').eq('user_id', otherId);
  return ((data ?? []) as unknown as { trip_id: string; trips: { name: string } | null }[]).map((r) => ({ id: r.trip_id, name: r.trips?.name ?? '' }));
}

/** Pick a square photo and upload it to the avatars bucket. Returns the public URL, or an error key. */
export async function pickAvatar(userId: string): Promise<{ url?: string; error?: 'tooBig' | 'failed' } | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
  if (res.canceled || !res.assets?.[0]) return null;
  const a = res.assets[0];
  try {
    const body = await (await fetch(a.uri)).arrayBuffer();
    if (body.byteLength > 3 * 1024 * 1024) return { error: 'tooBig' };
    const type = a.mimeType ?? 'image/jpeg';
    const path = `${userId}/${Date.now()}.${type.includes('png') ? 'png' : 'jpg'}`;
    const up = await supabase.storage.from('avatars').upload(path, body, { contentType: type });
    if (up.error) return { error: 'failed' };
    return { url: supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl };
  } catch {
    return { error: 'failed' };
  }
}

/** Usernames: 3 to 20 lowercase letters, numbers, dots or underscores. */
export const cleanUsername = (s: string) => s.trim().replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 20);
export const okUsername = (s: string) => /^[a-z0-9._]{3,20}$/.test(s);
export async function usernameFree(name: string) {
  const { data, error } = await supabase.rpc('username_free', { p_name: name });
  return error ? null : !!data;
}
