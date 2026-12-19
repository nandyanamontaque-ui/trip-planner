export type Mode = 'flight' | 'bus' | 'car' | 'train' | 'ferry';
export const MODES: Mode[] = ['flight', 'bus', 'car', 'train', 'ferry'];

export type Trip = { id: string; name: string; start_date: string; end_date: string | null; invite_code: string; join_mode?: 'open' | 'approve' | 'off'; currency?: string; party_size: number; inbox_code?: string; budget?: number | null; budget_split?: Record<string, number> | null; dates_set?: boolean; cover_url?: string | null; cover_credit?: string | null; rough_month?: string | null; created_by: string; created_at: string };
export type Leg = {
  id: string; trip_id: string; position: number; name: string; country: string | null; country_code?: string | null;
  lat: number | null; lon: number | null; nights: number; note?: string | null;
};
export type Place = {
  id: string; trip_id: string; leg_id: string; name: string; note: string | null;
  lat: number | null; lon: number | null; day_index: number | null; position: number;
} & PlaceInfo;
export type Segment = { id: string; trip_id: string; from_leg: string; to_leg: string; mode: Mode; hours: number | null; note?: string | null };
export type GeoResult = {
  name: string; country: string | null; country_code: string | null; lat: number; lon: number; label: string;
  // From Google, when it's set up.
  gplace?: string; address?: string; rating?: number | null; rating_count?: number | null; kind?: string | null; maps_url?: string | null; hours?: Hours | null;
};
/** Extra details a real place can carry (places in the plan and ideas). */
export type Hours = { open: { day: number; hour: number; minute: number }; close?: { day: number; hour: number; minute: number } }[];
export type PlaceInfo = { hours?: Hours | null; address?: string | null; rating?: number | null; rating_count?: number | null; kind?: string | null; maps_url?: string | null; gplace?: string | null };

export type Member = {
  user_id: string; role: 'owner' | 'member';
  profiles: { display_name: string | null; avatar_url?: string | null; pay_venmo?: string | null; pay_cashapp?: string | null; pay_paypal?: string | null; pay_zelle?: string | null; pay_applecash?: string | null; pay_cash?: boolean } | null;
};
export type Idea = {
  id: string; trip_id: string; leg_id: string | null; title: string; note: string | null; link: string | null;
  created_by: string; place_id: string | null; created_at: string;
  lat?: number | null; lon?: number | null; geo_tried?: boolean;
  /** Preset keys like 'cafe' or 'hike', or custom labels as 'c:<label>'. */
  tags?: string[];
} & PlaceInfo;
export type Vote = { idea_id: string; user_id: string; trip_id: string; must: boolean };

export const BOOKING_KINDS = ['flight', 'stay', 'transport', 'activity', 'other'] as const;
export type BookingKind = (typeof BOOKING_KINDS)[number];
export type Booking = {
  id: string; trip_id: string; leg_id: string | null; kind: BookingKind; title: string;
  start_date: string | null; start_time: string | null; end_date: string | null; end_time: string | null;
  from_place: string | null; to_place: string | null; address: string | null;
  confirmation: string | null; link: string | null; notes: string | null;
  travelers: string[]; source: 'manual' | 'email'; status?: 'confirmed' | 'pending' | 'planned'; created_by: string; created_at: string;
  price?: number | null; price_currency?: string | null; paid?: 'paid' | 'unpaid' | null; pay_by?: string | null;
  /** A return trip points at its outbound booking; the roundtrip price lives on the outbound. */
  return_of?: string | null;
};
/** Someone on the trip who hasn't joined Sendera yet. They can be in splits and bookings until they join and claim their spot. */
export type Guest = { id: string; trip_id: string; name: string; claimed_by: string | null; created_by: string | null; created_at: string };
export type InboundEmail = { id: string; trip_id: string; sender: string | null; subject: string | null; status: 'added' | 'nothing' | 'failed' | 'limit'; added: number; created_at: string };
export type BookingInput = Omit<Booking, 'id' | 'trip_id' | 'source' | 'status' | 'created_by' | 'created_at'> & { status?: 'confirmed' | 'planned' };
