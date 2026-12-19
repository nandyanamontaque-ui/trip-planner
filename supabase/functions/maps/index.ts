// Google place search and travel times for Sendera. The Google key never leaves the server.
// Results are cached (search 7 days, routes 30 days) and each person has a daily cap, so costs stay small.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CAP = { search: 150, route: 400 } as const;
const TTL_DAYS = { search: 7, route: 30 } as const;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pt = (v: any) => {
  const lat = num(v?.lat), lon = num(v?.lon);
  return lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
};
const r4 = (n: number) => n.toFixed(4);

const SEARCH_FIELDS = [
  'places.id', 'places.displayName', 'places.formattedAddress', 'places.location', 'places.rating',
  'places.userRatingCount', 'places.priceLevel', 'places.primaryTypeDisplayName', 'places.googleMapsUri', 'places.addressComponents', 'places.regularOpeningHours',
].join(',');

const MODES: Record<string, string> = { drive: 'DRIVE', walk: 'WALK', transit: 'TRANSIT', bike: 'BICYCLE' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return reply('ok');
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return reply({ error: 'auth' }, 401);
  const key = Deno.env.get('GOOGLE_MAPS_KEY');
  if (!key) return reply({ error: 'setup' }, 503);
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  let input: any;
  try { input = await req.json(); } catch { return reply({ error: 'bad_input' }, 400); }
  const action = input?.action === 'route' ? 'route' : input?.action === 'search' ? 'search' : null;
  if (!action) return reply({ error: 'bad_input' }, 400);

  // Build the request and its cache key.
  let cacheKey: string, call: () => Promise<Response>;
  if (action === 'search') {
    const q = typeof input.q === 'string' ? input.q.trim().slice(0, 120) : '';
    if (q.length < 2) return reply({ error: 'bad_input' }, 400);
    const near = pt(input.near);
    const lang = input.lang === 'es' ? 'es' : 'en';
    cacheKey = `s2|${lang}|${q.toLowerCase()}|${near ? `${near.lat.toFixed(2)},${near.lon.toFixed(2)}` : ''}`;
    const body: Record<string, unknown> = { textQuery: q, languageCode: lang, pageSize: 8 };
    if (near) body.locationBias = { circle: { center: { latitude: near.lat, longitude: near.lon }, radius: 30000 } };
    call = () => fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': SEARCH_FIELDS },
      body: JSON.stringify(body),
    });
  } else {
    const a = pt(input.from), b = pt(input.to);
    const mode = MODES[input.mode] ?? 'DRIVE';
    if (!a || !b) return reply({ error: 'bad_input' }, 400);
    cacheKey = `r|${mode}|${r4(a.lat)},${r4(a.lon)}|${r4(b.lat)},${r4(b.lon)}`;
    const body: Record<string, unknown> = {
      origin: { location: { latLng: { latitude: a.lat, longitude: a.lon } } },
      destination: { location: { latLng: { latitude: b.lat, longitude: b.lon } } },
      travelMode: mode,
    };
    call = () => fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters' },
      body: JSON.stringify(body),
    });
  }

  const fresh = new Date(Date.now() - TTL_DAYS[action] * 86400000).toISOString();
  const hit = await admin.from('map_cache').select('data').eq('key', cacheKey).gte('created_at', fresh).maybeSingle();
  if (hit.data) return reply({ ...hit.data.data, cached: true });

  const since = new Date(Date.now() - 86400000).toISOString();
  const { count } = await admin.from('map_usage').select('id', { count: 'exact', head: true })
    .eq('user_id', u.user.id).eq('kind', action).gte('created_at', since);
  if ((count ?? 0) >= CAP[action]) return reply({ error: 'limit' }, 429);

  const res = await call();
  const raw = await res.json().catch(() => null);
  if (!res.ok) {
    console.error('google', action, res.status, JSON.stringify(raw)?.slice(0, 500));
    return reply({ error: 'google', status: res.status }, 502);
  }
  await admin.from('map_usage').insert({ user_id: u.user.id, kind: action });

  let out: Record<string, unknown>;
  if (action === 'search') {
    out = {
      results: (raw?.places ?? []).map((p: any) => {
        const cc = (p.addressComponents ?? []).find((c: any) => (c.types ?? []).includes('country'));
        return {
          id: String(p.id ?? ''),
          name: String(p.displayName?.text ?? ''),
          address: String(p.formattedAddress ?? ''),
          lat: num(p.location?.latitude), lon: num(p.location?.longitude),
          rating: num(p.rating), rating_count: num(p.userRatingCount),
          price: typeof p.priceLevel === 'string' ? p.priceLevel : null,
          kind: p.primaryTypeDisplayName?.text ?? null,
          maps_url: typeof p.googleMapsUri === 'string' && p.googleMapsUri.startsWith('https://') ? p.googleMapsUri : null,
          country: cc?.longText ?? null,
          country_code: typeof cc?.shortText === 'string' ? cc.shortText.toLowerCase() : null,
          hours: Array.isArray(p.regularOpeningHours?.periods) ? p.regularOpeningHours.periods.slice(0, 21) : null,
        };
      }).filter((p: any) => p.name && p.lat != null && p.lon != null),
    };
  } else {
    const r = raw?.routes?.[0];
    const secs = r?.duration ? parseFloat(String(r.duration)) : NaN;
    out = r && Number.isFinite(secs) ? { found: true, hours: secs / 3600, km: (r.distanceMeters ?? 0) / 1000 } : { found: false };
  }
  await admin.from('map_cache').upsert({ key: cacheKey, data: out, created_at: new Date().toISOString() });
  return reply(out);
});
