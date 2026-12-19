// Sendera reminders by web push.
//   {action:'key'}   -> the public VAPID key browsers subscribe with (keys are made once, server-side, and never leave here)
//   {action:'test'}  -> sends a test notification to the signed-in person's browsers
//   {action:'daily'} -> run once a day by pg_cron (needs x-cron-secret): to-dos coming due and travel documents expiring
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const SITE = 'https://getsendera.com';

async function secret(name: string) {
  const { data } = await admin.from('app_secrets').select('value').eq('name', name).maybeSingle();
  return data?.value as string | undefined;
}

async function vapid() {
  let pub = await secret('vapid_public'), priv = await secret('vapid_private');
  if (!pub || !priv) {
    const k = webpush.generateVAPIDKeys();
    // Only one set of keys may ever exist: insert without overwrite, then read back whatever won.
    await admin.from('app_secrets').upsert([{ name: 'vapid_public', value: k.publicKey }, { name: 'vapid_private', value: k.privateKey }], { onConflict: 'name', ignoreDuplicates: true });
    pub = await secret('vapid_public'); priv = await secret('vapid_private');
  }
  webpush.setVapidDetails('mailto:getsendera@gmail.com', pub!, priv!);
  return pub!;
}

type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; lang: string };
type Note = { title: string; body: string; url: string; tag: string };

async function send(subs: Sub[], note: (lang: string) => Note) {
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(note(s.lang)), { TTL: 60 * 60 * 24 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await admin.from('push_subs').delete().eq('id', s.id); // the browser unsubscribed
    }
  }
  return sent;
}

const T = {
  en: {
    test: { title: 'Sendera reminders are on', body: 'We will remind you about to-dos and documents here.' },
    todo0: (x: string) => ({ title: 'Due today', body: x }),
    todo1: (x: string) => ({ title: 'Due tomorrow', body: x }),
    todo7: (x: string) => ({ title: 'Due in a week', body: x }),
    doc: (name: string, when: string) => ({ title: `${name} expires ${when}`, body: 'Renew it in time for your next trip. Many countries need 6 months left on a passport.' }),
  },
  es: {
    test: { title: 'Recordatorios de Sendera activados', body: 'Te recordaremos aquí tus pendientes y documentos.' },
    todo0: (x: string) => ({ title: 'Vence hoy', body: x }),
    todo1: (x: string) => ({ title: 'Vence mañana', body: x }),
    todo7: (x: string) => ({ title: 'Vence en una semana', body: x }),
    doc: (name: string, when: string) => ({ title: `${name} vence ${when}`, body: 'Renuévalo a tiempo para tu próximo viaje. Muchos países piden 6 meses de vigencia en el pasaporte.' }),
  },
};
const tr = (lang: string) => (lang === 'es' ? T.es : T.en);
const DOC_NAMES: Record<string, Record<string, string>> = {
  en: { passport: 'Your passport', visa: 'Your visa', license: "Your driver's license", insurance: 'Your travel insurance', other: 'A travel document' },
  es: { passport: 'Tu pasaporte', visa: 'Tu visa', license: 'Tu licencia de conducir', insurance: 'Tu seguro de viaje', other: 'Un documento de viaje' },
};
const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

/** Logs a reminder once; returns false if this person already got it. */
async function once(user: string, ref: string, stage: string) {
  const { data } = await admin.from('reminder_log').upsert({ user_id: user, ref_id: ref, stage }, { onConflict: 'user_id,ref_id,stage', ignoreDuplicates: true }).select('user_id');
  return (data ?? []).length > 0;
}

async function daily() {
  await vapid();
  const subsOf = async (users: string[]) => {
    if (!users.length) return [] as Sub[];
    const { data: off } = await admin.from('profiles').select('id').in('id', users).eq('notify', false);
    const mute = new Set((off ?? []).map((r) => r.id));
    const { data } = await admin.from('push_subs').select('*').in('user_id', users.filter((u) => !mute.has(u)));
    return (data ?? []) as Sub[];
  };
  let sent = 0;

  // To-dos due in 7 days, tomorrow, or today.
  const stages: [string, number][] = [['d7', 7], ['d1', 1], ['d0', 0]];
  for (const [stage, off] of stages) {
    const { data: todos } = await admin.from('trip_todos').select('id,trip_id,owner_id,assignee_id,title,trips(name)').eq('done', false).eq('due_date', day(off));
    for (const td of (todos ?? []) as any[]) {
      let users: string[] = td.owner_id ? [td.owner_id] : td.assignee_id ? [td.assignee_id] : [];
      if (!users.length) {
        const { data: m } = await admin.from('trip_members').select('user_id').eq('trip_id', td.trip_id);
        users = (m ?? []).map((r) => r.user_id);
      }
      for (const u of users) {
        if (!(await once(u, td.id, stage))) continue;
        const subs = await subsOf([u]);
        sent += await send(subs, (lang) => {
          const x = `${td.title}${td.trips?.name ? ` · ${td.trips.name}` : ''}`;
          const n = stage === 'd0' ? tr(lang).todo0(x) : stage === 'd1' ? tr(lang).todo1(x) : tr(lang).todo7(x);
          return { ...n, url: `${SITE}/trip/${td.trip_id}?tab=bookings`, tag: `todo-${td.id}` };
        });
      }
    }
  }

  // Travel documents expiring in about 6 months, 3 months, 1 month.
  const docStages: [string, number][] = [['m6', 180], ['m3', 90], ['m1', 30]];
  for (const [stage, off] of docStages) {
    const { data: docs } = await admin.from('travel_docs').select('id,user_id,kind,label,expires_on').eq('expires_on', day(off));
    for (const d of (docs ?? []) as any[]) {
      if (!(await once(d.user_id, d.id, stage))) continue;
      const subs = await subsOf([d.user_id]);
      sent += await send(subs, (lang) => {
        const name = d.label || DOC_NAMES[lang === 'es' ? 'es' : 'en'][d.kind] || DOC_NAMES.en.other;
        const when = new Date(`${d.expires_on}T12:00:00Z`).toLocaleDateString(lang === 'es' ? 'es' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        return { ...tr(lang).doc(name, when), url: `${SITE}/settings`, tag: `doc-${d.id}` };
      });
    }
  }
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return reply('ok');
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  const body = await req.json().catch(() => ({}));
  const action = body?.action;

  if (action === 'daily') {
    const want = await secret('cron_secret');
    if (!want || req.headers.get('x-cron-secret') !== want) return reply({ error: 'auth' }, 401);
    return reply({ sent: await daily() });
  }

  // Everything else is for a signed-in person.
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return reply({ error: 'auth' }, 401);

  if (action === 'key') return reply({ key: await vapid() });
  if (action === 'test') {
    await vapid();
    const { data } = await admin.from('push_subs').select('*').eq('user_id', u.user.id);
    const sent = await send((data ?? []) as Sub[], (lang) => ({ ...tr(lang).test, url: `${SITE}/settings`, tag: 'test' }));
    return reply({ sent });
  }
  return reply({ error: 'action' }, 400);
});
