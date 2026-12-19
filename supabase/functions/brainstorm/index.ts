// AI trip brainstormer: turns vibes, budget, group and length into 3 trip ideas.
// Runs on Supabase Edge Functions. Needs the ANTHROPIC_API_KEY secret.
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';

// Free: a few per week to try it. Premium: a fair-use cap so one account can't run up the bill.
const LIMITS = { free: { n: 3, days: 36500 }, premium: { n: 40, days: 30 }, plus: { n: 100, days: 30 } } as const;
const MODES = ['flight', 'bus', 'car', 'train', 'ferry'];

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const stop = {
  type: 'object', additionalProperties: false,
  required: ['name', 'country', 'country_code', 'lat', 'lon', 'nights', 'arrive_by', 'why', 'highlights'],
  properties: {
    name: { type: 'string', description: 'City or town name only, e.g. "Medellín"' },
    country: { type: 'string' },
    country_code: { type: 'string', description: 'ISO 3166-1 alpha-2, lowercase, e.g. "co"' },
    lat: { type: 'number' }, lon: { type: 'number' },
    nights: { type: 'integer' },
    arrive_by: { type: 'string', enum: ['start', ...MODES], description: '"start" for the first stop, else how you get here from the previous stop' },
    why: { type: 'string', description: 'One sentence on why this stop fits them' },
    highlights: { type: 'array', items: { type: 'string' }, description: '3 to 5 specific things to do or eat there' },
  },
};
const schema = {
  type: 'object', additionalProperties: false, required: ['ideas'],
  properties: {
    ideas: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['title', 'pitch', 'cost_per_person', 'cost_note', 'flight_estimate', 'best_time', 'stops'],
        properties: {
          title: { type: 'string', description: 'Short, fun trip name' },
          pitch: { type: 'string', description: 'Two sentences that sell the trip' },
          cost_per_person: { type: 'integer', description: 'Rough total per person in USD, excluding flights from home' },
          cost_note: { type: 'string', description: 'What the estimate covers, one short line' },
          flight_estimate: { type: 'string', description: 'Rough round-trip flight price per person from where they travel from, e.g. "~$350 round trip from Miami". If origin unknown, say so briefly.' },
          best_time: { type: 'string', description: 'Weather or season note for their dates, one short line' },
          stops: { type: 'array', items: stop },
        },
      },
    },
  },
};

const SYSTEM = `You are the trip brainstormer inside a group travel planning app.
Suggest exactly 3 distinct trips that fit what the travelers asked for. Make them genuinely different from each other (different regions or styles), not three versions of one idea.
Each trip's stop nights must add up to a total that fits the requested length (if it's a range or vague, pick a total that fits it; if open, pick what suits the trip). Keep the route realistic: don't cram in more stops than the length allows (roughly one stop per 3 or more nights unless they asked for a fast pace), and order stops so the travel between them makes geographic sense.
Highlights must be specific, real places, dishes or activities, not generic advice.
Budget estimates are rough, in USD per person, and exclude flights from home. Say if a trip is a stretch for their budget instead of hiding it.
If they give a flight budget, only suggest trips whose typical round-trip fare from their home area fits it (for example, from Florida with a $500 flight budget, think Caribbean, Mexico, Central America or US cities, not Europe or Asia). Always give a realistic flight estimate.
Tailor to the group: solo travelers want safe, social places; couples like romantic touches; groups need things that work for many people and lodging that fits a crowd.
Write all text in the language you are told to use.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return reply('ok');
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);

  const auth = req.headers.get('Authorization') ?? '';
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return reply({ error: 'auth' }, 401);

  const { data: ent } = await sb.from('entitlements').select('plan').maybeSingle();
  const plan = ent?.plan === 'plus' ? 'plus' : ent?.plan === 'premium' ? 'premium' : 'free';
  const lim = LIMITS[plan];
  const since = new Date(Date.now() - lim.days * 24 * 3600 * 1000).toISOString();
  const { count } = await sb.from('ai_usage').select('id', { count: 'exact', head: true }).gte('created_at', since);
  if ((count ?? 0) >= lim.n) return reply({ error: plan === 'free' ? 'limit_free' : 'limit', plan, limit: lim.n }, 429);

  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return reply({ error: 'setup' }, 503);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return reply({ error: 'bad_input' }, 400); }
  const clip = (v: unknown, n = 300) => (typeof v === 'string' ? v.slice(0, n) : '');
  const people = Math.max(1, Math.min(200, Number(input.people) || 1));
  const vibes = Array.isArray(input.vibes) ? input.vibes.slice(0, 12).map((v) => clip(v, 40)).filter(Boolean) : [];
  const lang = input.lang === 'es' ? 'Spanish' : 'English';
  const avoid = Array.isArray(input.avoid) ? input.avoid.slice(0, 30).map((v) => clip(v, 80)).filter(Boolean) : [];

  const ask = [
    `Travelers: ${people} ${people === 1 ? 'person (solo trip)' : 'people'}`,
    `Length: ${clip(input.length, 80) || 'not sure, suggest what fits'}`,
    `When: ${clip(input.when, 200) || 'flexible'}`,
    `Budget per person (USD, excluding flights from home): ${clip(input.budget, 60) || 'not set'}`,
    `Vibes: ${vibes.join(', ') || 'open to anything'}`,
    `Flight budget per person, round trip: ${clip(input.flight_budget, 60) || 'not set'}`,
    `Traveling from: ${clip(input.from, 80) || 'not given'}`,
    `Region or places they're considering: ${clip(input.where, 120) || 'anywhere'}`,
    `Anything else: ${clip(input.notes, 500) || 'nothing'}`,
    `Language for all text: ${lang}`,
  ].join('\n') + (avoid.length ? `\nAlready suggested to them, so give 3 different trips: ${avoid.join('; ')}` : '');

  // Streams newline-delimited JSON so the app can show progress live:
  // {"type":"think","text"} reasoning summaries, {"type":"text","text"} output as it's written, then {"type":"done","data"} or {"type":"error","error"}.
  const client = new Anthropic({ apiKey: key });
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(ctrl) {
      const send = (o: unknown) => ctrl.enqueue(enc.encode(JSON.stringify(o) + '\n'));
      try {
        const stream = client.beta.messages.stream({
          model: 'claude-sonnet-5-5',
          max_tokens: 16000,
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          thinking: { type: 'adaptive', display: 'summarized' },
          output_config: { effort: 'low', format: { type: 'json_schema', schema } },
          system: SYSTEM,
          messages: [{ role: 'user', content: ask }],
        } as any);
        for await (const ev of stream as any) {
          if (ev.type === 'content_block_delta' && ev.delta?.type === 'thinking_delta' && ev.delta.thinking) send({ type: 'think', text: ev.delta.thinking });
          else if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') send({ type: 'text', text: ev.delta.text });
        }
        const res: any = await stream.finalMessage();
        if (res.stop_reason === 'refusal') { send({ type: 'error', error: 'refused' }); return; }
        // If a fallback model took over, only its output counts.
        const blocks: any[] = res.content;
        const from = blocks.map((b) => b.type).lastIndexOf('fallback') + 1;
        const text = blocks.slice(from).filter((b) => b.type === 'text').map((b) => b.text).join('');
        if (!text) { send({ type: 'error', error: 'empty' }); return; }
        const out = JSON.parse(text);
        // Only successful requests count toward the limit.
        await sb.from('ai_usage').insert({ kind: 'brainstorm' });
        send({ type: 'done', data: out });
      } catch (e) {
        console.error(e);
        send({ type: 'error', error: e instanceof Anthropic.AuthenticationError ? 'setup' : e instanceof Anthropic.RateLimitError ? 'busy' : 'failed' });
      } finally {
        ctrl.close();
      }
    },
  });
  return new Response(body, { headers: { ...cors, 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-cache' } });
});
