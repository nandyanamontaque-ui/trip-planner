// Premium: the AI searches the web for real flight and stay options for a trip, and the app can save them as planned bookings.
// Counts toward the same AI allowance as the brainstormer (keep LIMITS in step with supabase/functions/brainstorm).
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';

const PREM = { n: 40, days: 30 } as const;
const PLUS = { n: 100, days: 30 } as const;
// A flight or stay search runs several web searches, so it costs about 3 normal AI uses.
const COST = 3;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const optionsTool = {
  name: 'show_options',
  description: 'Show the person the options you found. Call this once, at the end, after searching.',
  strict: true,
  eager_input_streaming: true,
  input_schema: {
    type: 'object', additionalProperties: false, required: ['summary', 'options'],
    properties: {
      summary: { type: 'string', description: 'One or two sentences: what prices look like for these dates and any tip (cheaper nearby airport, best area to stay).' },
      options: {
        type: 'array', description: '3 to 5 real options you found, best first.',
        items: {
          type: 'object', additionalProperties: false,
          required: ['title', 'provider', 'price_text', 'price_usd', 'details', 'why', 'url'],
          properties: {
            title: { type: 'string', description: 'Flight: like "Miami to Medellín, nonstop". Stay: the property name.' },
            provider: { type: 'string', description: 'Airline(s) for a flight, or the area/neighborhood for a stay.' },
            price_text: { type: 'string', description: 'Price as seen, like "from ~$310 round trip" or "~$95/night". Say "price not listed" if unknown.' },
            price_usd: { type: 'integer', description: 'Best guess total per person in USD for a flight, or per night for a stay. 0 if unknown.' },
            details: { type: 'string', description: 'Flight: stops, typical duration, airports. Stay: type, rating, standout features.' },
            why: { type: 'string', description: 'One short sentence on why it fits them.' },
            url: { type: 'string', description: 'A link that appeared in your search results for this option. Empty string if none. Never invent a URL.' },
          },
        },
      },
    },
  },
};

const SYSTEM = `You help travelers find flights and places to stay inside a group trip planning app.
Search the web for current options that fit their dates, budget and group, then call show_options once with 3 to 5 options.
Rules:
- Use real airlines, routes and properties you saw in search results. Prices online change fast: give them as approximate ("~$", "from") and never claim a price is guaranteed.
- Only use URLs that appeared in your search results. Prefer the airline's or property's own page or a well known booking site.
- For flights, mention nonstop vs stops and nearby airports that are often cheaper.
- For stays, pick an area that suits the trip and the group size (a group of 5 may want an apartment or house).
- Keep each field short, it shows on a phone. Write in the language you are told to use.`;

const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n).trim() : '');
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return reply('ok');
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return reply({ error: 'auth' }, 401);

  let input: Record<string, unknown>;
  try { input = await req.json(); } catch { return reply({ error: 'bad_input' }, 400); }

  // Finding bookings with AI is a premium feature.
  // Inside a trip, a Trip Pass or a Premium Plus owner unlocks Premium for everyone on it.
  const { data: myPlan } = await sb.rpc('my_plan', { p_trip: typeof input.trip_id === 'string' && input.trip_id ? input.trip_id.slice(0, 60) : null });
  if (myPlan !== 'premium' && myPlan !== 'plus') return reply({ error: 'premium_only' }, 403);
  const PREMIUM = myPlan === 'plus' ? PLUS : PREM;
  const since = new Date(Date.now() - PREMIUM.days * 86400000).toISOString();
  const { count } = await sb.from('ai_usage').select('id', { count: 'exact', head: true }).gte('created_at', since);
  if ((count ?? 0) + COST > PREMIUM.n) return reply({ error: 'limit', plan: myPlan, limit: PREMIUM.n }, 429);

  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) return reply({ error: 'setup' }, 503);

  const tripId = str(input.trip_id, 60);
  const kind = input.kind === 'stay' ? 'stay' : 'flight';
  const from = str(input.from, 120), to = str(input.to, 120);
  const start = day(input.start), end = day(input.end);
  const roundTrip = input.round_trip === true;
  const budget = str(input.budget, 120), notes = str(input.notes, 400);
  const people = Math.min(50, Math.max(1, Number(input.people) || 1));
  const lang = input.lang === 'es' ? 'Spanish' : 'English';
  if (!tripId || !to || (kind === 'flight' && !from)) return reply({ error: 'bad_input' }, 400);

  // Row Level Security means this only works for people on the trip.
  const t = await sb.from('trips').select('name').eq('id', tripId).single();
  if (t.error || !t.data) return reply({ error: 'not_found' }, 404);

  const ask = kind === 'flight'
    ? [
      `Find flights from ${from} to ${to}.`,
      `${roundTrip ? 'Round trip' : 'One way'}, leaving ${start || 'flexible dates'}${roundTrip && end ? `, returning ${end}` : ''}.`,
      `Travelers: ${people}.`,
      budget && `Flight budget per person: ${budget}.`,
    ]
    : [
      `Find places to stay in ${to}.`,
      `Check in ${start || 'flexible'}, check out ${end || 'flexible'}.`,
      `Guests: ${people}${people === 1 ? ' (solo)' : ''}.`,
      budget && `Budget: ${budget}.`,
    ];
  const prompt = [`Trip: ${t.data.name}`, ...ask, notes && `Also: ${notes}`, `Language: ${lang}`].filter(Boolean).join('\n');

  // Streams newline-delimited JSON so the app can show what the AI is doing:
  // {"type":"search","q"} each web search, {"type":"sites","sites"} where it looked, {"type":"think","text"}, then {"type":"done","data"} or {"type":"error","error"}.
  const client = new Anthropic({ apiKey: key });
  const enc = new TextEncoder();
  const body = new ReadableStream({
    async start(ctrl) {
      const send = (o: unknown) => ctrl.enqueue(enc.encode(JSON.stringify(o) + '\n'));
      try {
        const messages: any[] = [{ role: 'user', content: prompt }];
        let container: string | undefined;
        let result: any = null;
        // The search loop can pause on long turns; resume a few times at most.
        for (let turn = 0; turn < 4 && !result; turn++) {
          const stream = client.beta.messages.stream({
            model: 'claude-sonnet-5-5',
            max_tokens: 16000,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            thinking: { type: 'adaptive', display: 'summarized' },
            output_config: { effort: 'low' },
            system: SYSTEM,
            tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 5 }, optionsTool],
            tool_choice: { type: 'auto' },
            messages,
            ...(container ? { container } : {}),
          } as any);
          const partial = new Map<number, { name: string; json: string }>();
          for await (const ev of stream as any) {
            if (ev.type === 'content_block_start') {
              const b = ev.content_block;
              if (b?.type === 'server_tool_use' && b.name === 'web_search') partial.set(ev.index, { name: 'web_search', json: '' });
              else if (b?.type === 'web_search_tool_result' && Array.isArray(b.content)) {
                const sites = [...new Set(b.content.map((r: any) => { try { return new URL(r.url).hostname.replace(/^www\./, ''); } catch { return ''; } }).filter(Boolean))].slice(0, 6);
                if (sites.length) send({ type: 'sites', sites });
              }
            } else if (ev.type === 'content_block_delta') {
              if (ev.delta?.type === 'thinking_delta' && ev.delta.thinking) send({ type: 'think', text: ev.delta.thinking });
              else if (ev.delta?.type === 'input_json_delta' && partial.has(ev.index)) partial.get(ev.index)!.json += ev.delta.partial_json;
            } else if (ev.type === 'content_block_stop' && partial.has(ev.index)) {
              try { const q = JSON.parse(partial.get(ev.index)!.json).query; if (q) send({ type: 'search', q }); } catch { /* ignore */ }
              partial.delete(ev.index);
            }
          }
          const res: any = await stream.finalMessage();
          if (res.container?.id) container = res.container.id;
          if (res.stop_reason === 'refusal') { send({ type: 'error', error: 'refused' }); return; }
          // If a fallback model took over, only its output counts.
          const blocks: any[] = res.content;
          const fromIdx = blocks.map((b) => b.type).lastIndexOf('fallback') + 1;
          const call = blocks.slice(fromIdx).find((b) => b.type === 'tool_use' && b.name === 'show_options');
          if (call) { result = call.input; break; }
          if (res.stop_reason !== 'pause_turn') break;
          messages.push({ role: 'assistant', content: res.content });
        }
        if (!result || !Array.isArray(result.options) || !result.options.length) { send({ type: 'error', error: 'empty' }); return; }
        // Drop anything that isn't a web link.
        for (const o of result.options) if (!/^https:\/\//i.test(o.url ?? '')) o.url = '';
        // Only successful requests count toward the limit.
        await sb.from('ai_usage').insert(Array.from({ length: COST }, () => ({ kind: `book_${kind}` })));
        send({ type: 'done', data: result });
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
