import { supabase } from './supabase';

export type Person = {
  id: string; username: string | null; display_name: string | null; avatar_url: string | null;
  /** null = not friends, 'pending' = a request is waiting, 'accepted' = friends. */
  status: 'pending' | 'accepted' | null; requested_by: string | null; trips?: number;
};

/** People by username (starts with what you type). */
export async function findPeople(q: string): Promise<Person[]> {
  const clean = q.trim().replace(/^@/, '');
  if (clean.length < 2) return [];
  const { data } = await supabase.rpc('find_people', { q: clean });
  return (data ?? []) as Person[];
}

/** Friends, requests both ways, and people from your trips to suggest. */
export async function myPeople(): Promise<Person[]> {
  const { data } = await supabase.rpc('my_people');
  return (data ?? []) as Person[];
}

/** Ask to be friends, or accept if they already asked you. Returns the new status. */
export async function addFriend(id: string) {
  const { data, error } = await supabase.rpc('friend_request', { other: id });
  return error ? null : (data as 'pending' | 'accepted');
}

export async function removeFriend(id: string) {
  return supabase.rpc('friend_remove', { other: id });
}

export async function addFriendToTrip(tripId: string, friendId: string) {
  return supabase.rpc('add_friend_to_trip', { p_trip: tripId, friend: friendId });
}
