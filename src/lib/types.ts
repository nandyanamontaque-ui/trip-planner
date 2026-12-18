export type Mode = 'flight' | 'bus' | 'car' | 'train' | 'ferry';
export const MODES: Mode[] = ['flight', 'bus', 'car', 'train', 'ferry'];

export type Trip = { id: string; name: string; start_date: string; end_date: string | null; invite_code: string; created_by: string; created_at: string };
export type Leg = {
  id: string; trip_id: string; position: number; name: string; country: string | null; country_code?: string | null;
  lat: number | null; lon: number | null; nights: number;
};
export type Place = {
  id: string; trip_id: string; leg_id: string; name: string; note: string | null;
  lat: number | null; lon: number | null; day_index: number | null; position: number;
};
export type Segment = { id: string; trip_id: string; from_leg: string; to_leg: string; mode: Mode; hours: number | null };
export type GeoResult = { name: string; country: string | null; country_code: string | null; lat: number; lon: number; label: string };

export type Member = { user_id: string; role: 'owner' | 'member'; profiles: { display_name: string | null } | null };
export type Idea = {
  id: string; trip_id: string; leg_id: string | null; title: string; note: string | null; link: string | null;
  created_by: string; place_id: string | null; created_at: string;
};
export type Vote = { idea_id: string; user_id: string; trip_id: string; must: boolean };
