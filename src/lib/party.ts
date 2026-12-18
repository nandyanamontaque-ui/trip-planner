import type { TripData } from './trip-data';

export type PartyMode = 'solo' | 'duo' | 'crew' | 'group';

/** How many people are going: what the trip says, or more if more have already joined. */
export function partySize(d: Pick<TripData, 'trip' | 'members'>) {
  return Math.max(d.trip.party_size ?? 1, d.members.length, 1);
}

/** The app tunes itself by group size: 1 solo, 2 duo, 3 to 5 crew, 6 or more a big group. */
export function partyMode(n: number): PartyMode {
  return n <= 1 ? 'solo' : n === 2 ? 'duo' : n <= 5 ? 'crew' : 'group';
}
