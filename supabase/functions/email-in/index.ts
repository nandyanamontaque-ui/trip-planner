// Booking email imports. Cloudflare Email Routing receives mail for <inbox_code>@trips.getsendera.com and a tiny
// Email Worker (cloudflare/email-worker.js) posts the raw email here. We only read emails sent by someone on that
// trip, ask Claude to pull out the bookings, and add them as "pending" so a person confirms each one in the app.
// The worker has no secret: the trip's address plus a member's own email address is what lets an email in.
import Anthropic from 'npm:@anthropic-ai/sdk';
import PostalMime from 'npm:postal-mime@2';
import { createClient } from 'npm:@supabase/supabase-js@2';

const PER_TRIP_PER_DAY = 25;
const KINDS = ['flight', 'stay', 'transport', 'activity', 'other'] as const;

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const bookingsTool = {
  name: 'save_bookings',
  description: 'Save the bookings found in the email. Call this exactly once. Use an empty list if the email has no booking in it.',
  strict: true,
  input_schema: {
    type: 'object', additionalProperties: false, required: ['bookings'],
    properties: {
      bookings: {
        type: 'array',
        description: 'One entry per booking. A round trip is two flights (out and back). A flight with a connection is one entry per flight leg only if the legs are on different days; otherwise one entry for the whole journey.',
        items: {
          type: 'object', additionalProperties: false,
          required: ['kind', 'title', 'start_date', 'start_time', 'end_date', 'end_time', 'from_place', 'to_place', 'address', 'confirmation', 'link', 'notes', 'stop', 'travelers'],
          properties: {
            kind: { type: 'string', enum: [...KINDS] },
            title: { type: 'string', description: 'Short, like "Avianca AV 31" or "Casa Lleras (Airbnb)" or "Coffee farm tour".' },
            start_date: { type: 'string', description: 'YYYY-MM-DD: departure, check-in or start. Empty string if not stated.' },
            start_time: { type: 'string', description: 'HH:MM 24h local time, or empty string.' },
            end_date: { type: 'string', description: 'YYYY-MM-DD: arrival, check-out or end. Empty string if not stated.' },
            end_time: { type: 'string', description: 'HH:MM 24h local time, or empty string.' },
            from_place: { type: 'string', description: 'Flights and transport: where it leaves from, like "Miami (MIA)". Else empty.' },
            to_place: { type: 'string', description: 'Flights and transport: where it arrives, like "Medellín (MDE)". Else empty.' },
            address: { type: 'string', description: 'Stays and activities: the address if given. Else empty.' },
            confirmation: { type: 'string', description: 'Confirmation, booking or reservation code. Empty if none.' },
            link: { type: 'string', description: 'A https link from the email to manage the booking, if there is one. Never invent one. Else empty.' },
            notes: { type: 'string', description: 'One short line of useful details: seats, baggage, room type, total paid, check-in instructions. Else empty.' },
            stop: { type: 'integer', description: 'Number of the trip stop this belongs to, from the list (for a flight or train: the stop you arrive in). 0 if none fits.' },
            travelers: { type: 'array', items: { type: 'string' }, description: 'Passenger or guest names exactly as written in the email. Empty if none are listed.' },
          },
        },
      },
    },
  },
};

const SYSTEM = `You read travel confirmation emails (flights, hotels, Airbnb, trains, buses, tours, rental cars) for a group trip planning app and call save_bookings once.
Rules:
- Only save real, confirmed bookings in the email. Ignore ads, newsletters, "complete your booking" reminders and quotes; for those, save an empty list.
- Dates and times are local to where they happen, exactly as the email states. Never guess a date that is not there.
- If the email is a change or cancellation, say so in notes ("Changed: new time", "Cancelled") and still save the booking as it now stands.
- Keep every field short; it shows on a phone. Write titles and notes in the language you are told.`;

const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const hm = (v: unknown) => (typeof v === 'string' && /^\d{2}:\d{2}$/.test(v) ? v : null);
const htmlToText = (h: string) => h
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n')
  .replace(/<a [^>]*href="(https:[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
const addDays = (d: string, n: number) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  const to = (req.headers.get('x-to') ?? '').toLowerCase();
  const m = to.match(/^([a-z0-9-]{3,40})@trips\.getsendera\.com$/);
  if (!m) return reply({ error: 'unknown_address' }, 404);

  const raw = await req.arrayBuffer();
  if (raw.byteLength > 15_000_000) return reply({ error: 'too_big' }, 413);
  let mail: any;
  try { mail = await PostalMime.parse(raw); } catch { return reply({ error: 'unreadable' }, 400); }

  const senders = [req.headers.get('x-from') ?? '', mail.from?.address ?? '', mail.sender?.address ?? '', mail.replyTo?.[0]?.address ?? '']
    .map((x) => x.trim().toLowerCase()).filter((x) => x.includes('@'));
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: hit } = await admin.rpc('inbox_lookup', { code: m[1], senders });
  const row = Array.isArray(hit) ? hit[0] : null;
  if (!row) return reply({ error: 'unknown_address' }, 404);
  // Only people on the trip can add to it (this also keeps spam from costing AI money).
  if (!row.user_id) return reply({ error: 'not_member' }, 403);
  const tripId: string = row.trip_id, sender: string = row.user_id;
  const subject = s(mail.subject, 200) || null;

  const since = new Date(Date.now() - 86400000).toISOString();
  const { count } = await admin.from('inbound_emails').select('id', { count: 'exact', head: true }).eq('trip_id', tripId).gte('created_at', since);
  if ((count ?? 0) >= PER_TRIP_PER_DAY) {
    await admin.from('inbound_emails').insert({ trip_id: tripId, sender, subject, status: 'limit' });
    return reply({ error: 'limit' }, 429);
  }

  const key = Deno.env.get('ANTHROPIC_API_KEY');
  if (!key) { await admin.from('inbound_emails').insert({ trip_id: tripId, sender, subject, status: 'failed' }); return reply({ error: 'setup' }, 503); }

  const [trip, legs, members, me] = await Promise.all([
    admin.from('trips').select('name, start_date').eq('id', tripId).single(),
    admin.from('legs').select('id, name, nights, position').eq('trip_id', tripId).order('position'),
    admin.from('trip_members').select('user_id, profiles(display_name)').eq('trip_id', tripId),
    admin.from('profiles').select('lang').eq('id', sender).maybeSingle(),
  ]);
  const legList = (legs.data ?? []) as { id: string; name: string; nights: number }[];
  let k = 0;
  const stops = legList.map((l, i) => { const a = addDays(trip.data!.start_date, k); k += l.nights; return `${i + 1}. ${l.name}: ${a} to ${addDays(trip.data!.start_date, k)}`; });

  const body = (mail.text && mail.text.trim().length > 40 ? mail.text : htmlToText(mail.html ?? mail.text ?? '')).slice(0, 60000);
  const pdfs = (mail.attachments ?? [])
    .filter((a: any) => a.mimeType === 'application/pdf' && a.content && a.content.byteLength < 8_000_000).slice(0, 2);
  const b64 = (buf: ArrayBuffer) => { const u = new Uint8Array(buf); let out = ''; for (let i = 0; i < u.length; i += 0x8000) out += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(out); };
  const content: any[] = pdfs.map((a: any) => ({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64(a.content) } }));
  content.push({ type: 'text', text: [
    `Trip: ${trip.data?.name}`,
    stops.length ? `Trip stops (number. place: arrive to leave):\n${stops.join('\n')}` : 'The trip has no stops yet; use stop 0.',
    `Language: ${me.data?.lang === 'es' ? 'Spanish' : 'English'}`,
    `Email subject: ${mail.subject ?? ''}`,
    `Email from: ${mail.from?.name ?? ''} <${mail.from?.address ?? ''}>`,
    `Email body:\n${body}`,
  ].join('\n\n') });

  let found: any[] = [];
  try {
    const client = new Anthropic({ apiKey: key });
    const res: any = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 8000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low' },
      system: SYSTEM,
      tools: [bookingsTool],
      tool_choice: { type: 'auto' },
      messages: [{ role: 'user', content }],
    } as any);
    if (res.stop_reason === 'refusal') throw new Error('refused');
    const blocks: any[] = res.content;
    const fromIdx = blocks.map((b) => b.type).lastIndexOf('fallback') + 1;
    const call = blocks.slice(fromIdx).find((b) => b.type === 'tool_use' && b.name === 'save_bookings');
    if (!call) throw new Error('no tool call');
    found = Array.isArray(call.input?.bookings) ? call.input.bookings.slice(0, 12) : [];
  } catch (e) {
    console.error(e);
    await admin.from('inbound_emails').insert({ trip_id: tripId, sender, subject, status: 'failed' });
    return reply({ error: 'failed' }, 200);
  }

  // Match names on the booking to people on the trip by first name; otherwise it's for whoever forwarded it.
  const people = ((members.data ?? []) as any[]).map((x) => ({ id: x.user_id as string, first: String(x.profiles?.display_name ?? '').trim().split(/\s+/)[0].toLowerCase() }));
  const rows = found.filter((b) => KINDS.includes(b.kind) && s(b.title, 200)).map((b) => {
    const named = (Array.isArray(b.travelers) ? b.travelers : []).map((n: unknown) => String(n).toLowerCase());
    const travelers = people.filter((p) => p.first.length > 1 && named.some((n: string) => n.split(/[\s,/]+/).includes(p.first))).map((p) => p.id);
    let start_date = day(b.start_date), end_date = day(b.end_date);
    if (start_date && end_date && end_date < start_date) end_date = start_date;
    const leg = Number.isInteger(b.stop) && b.stop >= 1 && b.stop <= legList.length ? legList[b.stop - 1].id : null;
    const link = s(b.link, 1000);
    return {
      trip_id: tripId, leg_id: leg, kind: b.kind, title: s(b.title, 200),
      start_date, start_time: hm(b.start_time), end_date, end_time: hm(b.end_time),
      from_place: s(b.from_place, 200) || null, to_place: s(b.to_place, 200) || null, address: s(b.address, 400) || null,
      confirmation: s(b.confirmation, 100) || null, link: /^https:\/\//i.test(link) ? link : null, notes: s(b.notes, 2000) || null,
      travelers: travelers.length ? travelers : [sender], source: 'email', status: 'pending', created_by: sender,
    };
  });

  if (rows.length) {
    const ins = await admin.from('bookings').insert(rows);
    if (ins.error) {
      console.error(ins.error);
      await admin.from('inbound_emails').insert({ trip_id: tripId, sender, subject, status: 'failed' });
      return reply({ error: 'failed' }, 200);
    }
  }
  await admin.from('inbound_emails').insert({ trip_id: tripId, sender, subject, status: rows.length ? 'added' : 'nothing', added: rows.length });
  return reply({ ok: true, added: rows.length });
});
