// Stripe calls this after someone pays through a Sendera Payment Link (web only).
// It turns on the plan for the matching account. Deployed with verify_jwt off:
// Stripe has no Supabase login, so every request is checked against STRIPE_WEBHOOK_SECRET instead.
//
// How a payment is matched to a plan, without needing a Stripe API key:
//   subscription  $4.99 / $29.99  -> premium     $9.99 / $59.99 -> plus
//   one-time      $19.99          -> founding (a year of Premium + badge)
//   one-time      $9.99           -> Trip Pass (needs the trip id in client_reference_id)
// The app opens each link with ?client_reference_id=<user id>[__<trip id>]&prefilled_email=<email>.
import { createClient } from 'npm:@supabase/supabase-js@2';

const PREMIUM_SUB = [499, 2999];
const PLUS_SUB = [999, 5999];
const FOUNDING = 1999;
const PASS = 999;

const ok = (body: unknown = { ok: true }, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Stripe's signature check: HMAC-SHA256 of "<timestamp>.<raw body>", within 5 minutes. */
async function verify(raw: string, header: string | null, secret: string) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=', 2)).filter((p) => p.length === 2).map(([k, v]) => [k, v]));
  const sigs = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  const t = Number(parts.t);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${raw}`)));
  return sigs.some((s) => s.length === want.length && [...s].every((ch, i) => ch === want[i]));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  if (req.method !== 'POST') return ok({ error: 'method' }, 405);
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!secret) return ok({ error: 'setup' }, 503);
  const raw = await req.text();
  if (!(await verify(raw, req.headers.get('stripe-signature'), secret))) return ok({ error: 'signature' }, 400);

  const ev = JSON.parse(raw);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // Stripe retries: handle each event once.
  const { data: seen } = await sb.from('stripe_events').select('id').eq('id', ev.id).maybeSingle();
  if (seen) return ok({ ok: true, dup: true });

  const o = ev.data?.object ?? {};

  if (ev.type === 'checkout.session.completed') {
    if (o.payment_status && o.payment_status !== 'paid' && o.payment_status !== 'no_payment_required') return ok({ ok: true, skipped: 'unpaid' });
    // Adaptive Pricing: buyers abroad may pay in their own currency; currency_conversion keeps the USD amounts.
    const usd = o.currency_conversion ?? o;
    const amount = Number(usd.amount_subtotal ?? usd.amount_total ?? 0);
    const kind = o.mode === 'subscription'
      ? (PLUS_SUB.includes(amount) ? 'plus' : PREMIUM_SUB.includes(amount) ? 'premium' : null)
      : (amount === FOUNDING ? 'founding' : amount === PASS ? 'pass' : null);
    const [refUser, refTrip] = String(o.client_reference_id ?? '').split('__');
    const email: string | null = o.customer_details?.email ?? o.customer_email ?? null;
    let userId: string | null = UUID.test(refUser ?? '') ? refUser : null;
    if (!userId && email) {
      const { data } = await sb.rpc('user_by_email', { p_email: email });
      userId = (data as string | null) ?? null;
    }
    const tripId = UUID.test(refTrip ?? '') ? refTrip : null;
    const row = { id: ev.id, type: ev.type, email, user_id: userId, kind, trip_id: tripId, sub_id: o.subscription ?? null, customer: o.customer ?? null, applied: false };
    if (kind && userId) {
      const { error } = await sb.rpc('apply_purchase', { p_user: userId, p_kind: kind, p_trip: tripId, p_sub: row.sub_id, p_customer: row.customer });
      if (error) return ok({ error: error.message }, 500); // Stripe will retry
      row.applied = true;
    }
    // Not applied yet = no account with that email (claimed at sign-up) or an amount we don't know (check by hand).
    await sb.from('stripe_events').insert(row);
    return ok({ ok: true, applied: row.applied, kind });
  }

  if (ev.type === 'customer.subscription.deleted' || ev.type === 'customer.subscription.updated') {
    const live = ['active', 'trialing', 'past_due'].includes(o.status);
    if (ev.type === 'customer.subscription.deleted' || !live) {
      await sb.rpc('end_subscription', { p_sub: o.id });
    } else {
      // Switched plans in the billing portal: follow the new price.
      const amount = Number(o.items?.data?.[0]?.price?.unit_amount ?? 0);
      const plan = PLUS_SUB.includes(amount) ? 'plus' : PREMIUM_SUB.includes(amount) ? 'premium' : null;
      if (plan) await sb.from('entitlements').update({ plan, plan_until: null, updated_at: new Date().toISOString() }).eq('stripe_sub', o.id);
    }
    await sb.from('stripe_events').insert({ id: ev.id, type: ev.type, sub_id: o.id, customer: o.customer ?? null, applied: true });
    return ok();
  }

  return ok({ ok: true, ignored: ev.type });
});
