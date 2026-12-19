// Free travel photos for trip covers, from Pexels (free API; needs the secret PEXELS_API_KEY).
//   {q} -> { hits: [{ thumb, full, page, by }] }   or 503 {error:'setup'} if no key yet (the app falls back to Wikimedia).
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return reply('ok');
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return reply({ error: 'auth' }, 401);

  const key = Deno.env.get('PEXELS_API_KEY');
  if (!key) return reply({ error: 'setup' }, 503);
  const input = await req.json().catch(() => ({}));
  const q = typeof input?.q === 'string' ? input.q.trim().slice(0, 100) : '';
  if (!q) return reply({ hits: [] });

  const url = `https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&orientation=landscape&size=large&per_page=24`;
  const r = await fetch(url, { headers: { Authorization: key } });
  if (!r.ok) return reply({ error: r.status === 429 ? 'busy' : 'failed' }, 502);
  const j = await r.json();
  const hits = ((j?.photos ?? []) as any[]).map((p) => ({
    thumb: p.src?.medium,
    full: p.src?.landscape ?? p.src?.large2x,
    page: p.url,
    by: p.photographer,
  })).filter((h) => h.thumb && h.full);
  return reply({ hits });
});
