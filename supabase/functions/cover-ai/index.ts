// AI trip cover images (Premium / Premium Plus) with Google's Gemini image model.
//   {action:'status', trip_id}           -> { plan, used, limit, ready }
//   {action:'make', trip_id, prompt}     -> { url } a new image saved in the covers bucket (not set as the cover yet)
// Needs the secret GEMINI_API_KEY (Dyana pastes it into Supabase). GEMINI_IMAGE_MODEL can override the model.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const LIMITS = { free: 0, premium: 10, plus: 30 } as const; // per 30 days
const MODEL = Deno.env.get('GEMINI_IMAGE_MODEL') || 'gemini-3.1-flash-lite-image';

const STYLE = 'Wide 16:9 travel cover image. No text, no letters, no logos, no watermarks, no borders. '
  + 'No recognizable real people. Bright, inviting, high quality, made to sit behind a white trip title.';

async function generate(key: string, prompt: string): Promise<{ bytes: Uint8Array; mime: string } | { error: string }> {
  const url = `https://generativelanguage.googleapis.com/v1/models/${MODEL}:generateContent`;
  const contents = [{ parts: [{ text: `${prompt}\n\n${STYLE}` }] }];
  // The aspect ratio setting has had two names; try the current one, then the older one, then none.
  const configs = [
    { responseModalities: ['IMAGE'], responseFormat: { image: { aspectRatio: '16:9' } } },
    { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '16:9' } },
    { responseModalities: ['TEXT', 'IMAGE'] },
  ];
  let last = 'no_image';
  for (const generationConfig of configs) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents, generationConfig }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.status === 400 && /field|config|format|unknown|invalid json/i.test(JSON.stringify(j?.error ?? ''))) { last = 'bad_config'; continue; }
    if (!r.ok) {
      console.error('gemini', r.status, JSON.stringify(j?.error ?? j).slice(0, 400));
      return { error: r.status === 429 ? 'busy' : r.status === 403 || r.status === 401 ? 'setup' : 'failed' };
    }
    const parts = (j?.candidates?.[0]?.content?.parts ?? []) as any[];
    const img = parts.find((p) => !p.thought && (p.inlineData?.data || p.inline_data?.data));
    if (!img) return { error: j?.promptFeedback?.blockReason || j?.candidates?.[0]?.finishReason === 'SAFETY' ? 'blocked' : 'no_image' };
    const d = img.inlineData ?? img.inline_data;
    const bin = atob(d.data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes, mime: d.mimeType ?? d.mime_type ?? 'image/png' };
  }
  return { error: last };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return reply('ok');
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return reply({ error: 'auth' }, 401);

  const input = await req.json().catch(() => ({}));
  const tripId = typeof input?.trip_id === 'string' ? input.trip_id : '';
  if (!tripId) return reply({ error: 'bad_input' }, 400);

  // Row Level Security: only people on the trip can see it.
  const { data: trip } = await sb.from('trips').select('id').eq('id', tripId).maybeSingle();
  if (!trip) return reply({ error: 'not_found' }, 404);

  const { data: myPlan } = await sb.rpc('my_plan', { p_trip: tripId });
  const plan = myPlan === 'plus' ? 'plus' : myPlan === 'premium' ? 'premium' : 'free';
  const limit = LIMITS[plan];
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const { count } = await admin.from('cover_ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', u.user.id).gte('created_at', since);
  const used = count ?? 0;
  const key = Deno.env.get('GEMINI_API_KEY');

  if (input.action === 'status') return reply({ plan, used, limit, ready: !!key });
  if (input.action !== 'make') return reply({ error: 'action' }, 400);

  if (plan === 'free') return reply({ error: 'premium_only' }, 403);
  if (used >= limit) return reply({ error: 'limit', used, limit }, 429);
  if (!key) return reply({ error: 'setup' }, 503);
  const prompt = typeof input.prompt === 'string' ? input.prompt.trim().slice(0, 400) : '';
  if (prompt.length < 3) return reply({ error: 'bad_input' }, 400);

  const out = await generate(key, prompt);
  if ('error' in out) return reply({ error: out.error }, out.error === 'setup' ? 503 : 502);

  const ext = out.mime.includes('jpeg') ? 'jpg' : out.mime.includes('webp') ? 'webp' : 'png';
  const path = `${tripId}/ai-${Date.now()}.${ext}`;
  const up = await admin.storage.from('covers').upload(path, out.bytes, { contentType: out.mime, upsert: false });
  if (up.error) return reply({ error: 'failed' }, 500);
  await admin.from('cover_ai_usage').insert({ user_id: u.user.id, trip_id: tripId });
  const { data } = admin.storage.from('covers').getPublicUrl(path);
  return reply({ url: data.publicUrl, used: used + 1, limit });
});
