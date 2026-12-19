// Free travel photos for trip covers, from Unsplash (secret UNSPLASH_ACCESS_KEY) or Pexels (PEXELS_API_KEY).
//   {q}                    -> { hits: [{ thumb, full, page, by, track? }] }, or 503 {error:'setup'} with no key (the app falls back to Wikimedia)
//   {action:'used', track} -> tells Unsplash a photo was picked (their API rules ask for this)
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const UTM = 'utm_source=sendera&utm_medium=referral';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return reply('ok');
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return reply({ error: 'auth' }, 401);

  const unsplash = Deno.env.get('UNSPLASH_ACCESS_KEY');
  const pexels = Deno.env.get('PEXELS_API_KEY');
  const input = await req.json().catch(() => ({}));

  if (input?.action === 'used') {
    const t = typeof input.track === 'string' ? input.track : '';
    if (unsplash && t.startsWith('https://api.unsplash.com/')) await fetch(t, { headers: { Authorization: `Client-ID ${unsplash}` } }).catch(() => {});
    return reply({ ok: true });
  }

  if (!unsplash && !pexels) return reply({ error: 'setup' }, 503);
  const q = typeof input?.q === 'string' ? input.q.trim().slice(0, 100) : '';
  if (!q) return reply({ hits: [] });

  if (unsplash) {
    const r = await fetch(`https://api.unsplash.com/search/photos?query=${encodeURIComponent(q)}&orientation=landscape&per_page=24&content_filter=high`,
      { headers: { Authorization: `Client-ID ${unsplash}`, 'Accept-Version': 'v1' } });
    if (!r.ok) return reply({ error: r.status === 403 || r.status === 429 ? 'busy' : 'failed' }, 502);
    const j = await r.json();
    const hits = ((j?.results ?? []) as any[]).map((p) => ({
      thumb: p.urls?.small,
      full: p.urls?.raw ? `${p.urls.raw}&w=1600&q=80&fm=jpg&fit=crop` : p.urls?.regular,
      page: `${p.links?.html}?${UTM}`,
      by: p.user?.name,
      track: p.links?.download_location,
    })).filter((h) => h.thumb && h.full);
    return reply({ hits });
  }

  const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&orientation=landscape&size=large&per_page=24`, { headers: { Authorization: pexels! } });
  if (!r.ok) return reply({ error: r.status === 429 ? 'busy' : 'failed' }, 502);
  const j = await r.json();
  const hits = ((j?.photos ?? []) as any[]).map((p) => ({ thumb: p.src?.medium, full: p.src?.landscape ?? p.src?.large2x, page: p.url, by: p.photographer }))
    .filter((h) => h.thumb && h.full);
  return reply({ hits });
});
