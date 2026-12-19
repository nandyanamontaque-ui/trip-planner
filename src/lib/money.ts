// Money: expenses, who owes whom, and settle-up links. All amounts are summed in the trip's currency.

export type Expense = {
  id: string; trip_id: string; leg_id: string | null; title: string; category: CatKey;
  amount: number; currency: string; rate: number; paid_by: string; spent_on: string | null;
  split: 'equal' | 'amounts' | 'none'; notes: string | null; created_by: string; created_at: string;
  /** planned = not bought yet, booked = committed but not paid, paid = money has moved. Only paid counts in settle-up. */
  status: ExpenseStatus;
  /** Made from a booking's price; editing either one keeps the other in step. */
  booking_id?: string | null;
};
export const EXPENSE_STATUSES = ['paid', 'booked', 'planned'] as const;
export type ExpenseStatus = (typeof EXPENSE_STATUSES)[number];
export type Share = { expense_id: string; trip_id: string; user_id: string; amount: number };
export type Settlement = {
  id: string; trip_id: string; from_user: string; to_user: string; amount: number; currency: string;
  method: PayMethod | null; status?: 'pending' | 'confirmed'; created_by: string; created_at: string;
};
export type PayMethod = 'venmo' | 'cashapp' | 'paypal' | 'zelle' | 'applecash' | 'cash' | 'other';
export type PayHandles = { pay_venmo: string | null; pay_cashapp: string | null; pay_paypal: string | null; pay_zelle: string | null; pay_applecash?: string | null; pay_cash?: boolean };

export const CATEGORIES = ['flight', 'stay', 'food', 'transport', 'activity', 'shopping', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];
/** A typical trip budget split, used for "Suggest a split" (shares add up to 1). */
export const TYPICAL_SPLIT: Partial<Record<Category, number>> = { flight: 0.3, stay: 0.3, food: 0.2, activity: 0.1, transport: 0.05, other: 0.05 };
export const CATEGORY_ICON: Record<Category, string> = { flight: '✈️', food: '🍽️', stay: '🛏️', transport: '🚕', activity: '🎟️', shopping: '🛍️', other: '📌' };
/** A built-in category, or one people named themselves, stored as 'c:<name>'. */
export type CatKey = Category | `c:${string}`;
export const customCat = (name: string): CatKey => `c:${name.trim().replace(/\s+/g, ' ').slice(0, 30)}`;
export const isCustomCat = (k: string) => k.startsWith('c:');
export const catIcon = (k: string) => CATEGORY_ICON[k as Category] ?? '🏷️';
/** Built-in categories plus every custom one this trip uses (in its budget or its expenses). */
export function tripCats(split: Record<string, number> | null | undefined, expenses: { category: string }[]): CatKey[] {
  const own = [...new Set([...Object.keys(split ?? {}), ...expenses.map((e) => e.category)].filter(isCustomCat))].sort((a, b) => a.localeCompare(b));
  return [...CATEGORIES, ...(own as CatKey[])];
}

/** Common travel currencies first; anything else can be typed. */
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'MXN', 'COP', 'CAD', 'JPY', 'BRL', 'PEN', 'ARS', 'CLP', 'CRC', 'DOP', 'AUD', 'CHF', 'THB'];

const ZERO_DECIMALS = new Set(['JPY', 'COP', 'CLP', 'KRW', 'VND', 'ISK', 'HUF', 'PYG', 'UGX', 'IDR']);
export const decimals = (cur: string) => (ZERO_DECIMALS.has(cur) ? 0 : 2);
export const round = (n: number, cur: string) => { const f = 10 ** decimals(cur); return Math.round(n * f) / f; };

export function fmtMoney(n: number, cur: string, lang: string) {
  try {
    return new Intl.NumberFormat(lang === 'es' ? 'es' : 'en-US', { style: 'currency', currency: cur, maximumFractionDigits: decimals(cur), minimumFractionDigits: decimals(cur) }).format(n);
  } catch { return `${n.toFixed(decimals(cur))} ${cur}`; }
}

/** Splits an amount evenly in whole cents (or whole units), giving leftover cents to the first people. */
export function splitEven(amount: number, people: string[], cur: string): Record<string, number> {
  const f = 10 ** decimals(cur);
  const total = Math.round(amount * f);
  const base = Math.floor(total / people.length);
  let extra = total - base * people.length;
  const out: Record<string, number> = {};
  for (const p of people) { out[p] = (base + (extra > 0 ? 1 : 0)) / f; if (extra > 0) extra--; }
  return out;
}

export type ReceiptItem = { name: string; amount: string; who: string[] };

/** Splits a receipt line by line: each item is shared by the people on it, and tax and tip are shared in proportion to what each person ordered. */
export function splitItems(items: { amount: number; who: string[] }[], extra: number, cur: string): Record<string, number> {
  const f = 10 ** decimals(cur);
  const minor: Record<string, number> = {};
  for (const it of items) {
    if (!it.who.length || !(it.amount > 0)) continue;
    for (const [p, v] of Object.entries(splitEven(it.amount, it.who, cur))) minor[p] = (minor[p] ?? 0) + Math.round(v * f);
  }
  const sub = Object.values(minor).reduce((a, b) => a + b, 0);
  const extraMinor = Math.round(extra * f);
  if (sub > 0 && extraMinor) {
    const raw = Object.entries(minor).map(([p, v]) => ({ p, exact: (extraMinor * v) / sub }));
    let left = extraMinor - raw.reduce((a, r) => a + Math.floor(r.exact), 0);
    raw.sort((a, b) => (b.exact % 1) - (a.exact % 1));
    for (const r of raw) { minor[r.p] += Math.floor(r.exact) + (left > 0 ? 1 : 0); if (left > 0) left--; }
  }
  return Object.fromEntries(Object.entries(minor).map(([p, v]) => [p, v / f]));
}

/** Net balance per person in the trip currency: positive = is owed money, negative = owes. */
export function balances(expenses: Expense[], shares: Share[], settlements: Settlement[], tripCur: string, rates: Record<string, number> = {}) {
  const bal: Record<string, number> = {};
  const add = (u: string, n: number) => { bal[u] = (bal[u] ?? 0) + n; };
  const byExpense = new Map<string, Share[]>();
  for (const s of shares) byExpense.set(s.expense_id, [...(byExpense.get(s.expense_id) ?? []), s]);
  for (const e of expenses) {
    if ((e.status ?? 'paid') !== 'paid') continue; // planned or not paid yet: nobody owes anything
    add(e.paid_by, e.amount * e.rate);
    for (const s of byExpense.get(e.id) ?? []) add(s.user_id, -s.amount * e.rate);
  }
  for (const s of settlements) {
    if (s.status === 'pending') continue; // waiting for the person who got paid to confirm
    const r = s.currency === tripCur ? 1 : rates[s.currency] ?? 1;
    add(s.from_user, s.amount * r);
    add(s.to_user, -s.amount * r);
  }
  for (const u of Object.keys(bal)) bal[u] = round(bal[u], tripCur);
  return bal;
}

/** The fewest payments that settle everyone up (largest debts paid to largest credits first). */
export function settlePlan(bal: Record<string, number>, cur: string) {
  const eps = 1 / 10 ** decimals(cur) / 2;
  const owe = Object.entries(bal).filter(([, v]) => v < -eps).map(([u, v]) => ({ u, v: -v })).sort((a, b) => b.v - a.v);
  const get = Object.entries(bal).filter(([, v]) => v > eps).map(([u, v]) => ({ u, v })).sort((a, b) => b.v - a.v);
  const out: { from: string; to: string; amount: number }[] = [];
  let i = 0, j = 0;
  while (i < owe.length && j < get.length) {
    const x = Math.min(owe[i].v, get[j].v);
    const amount = round(x, cur);
    if (amount > 0) out.push({ from: owe[i].u, to: get[j].u, amount });
    owe[i].v -= x; get[j].v -= x;
    if (owe[i].v <= eps) i++;
    if (get[j].v <= eps) j++;
  }
  return out;
}

const clean = (s: string) => s.trim().replace(/^[@$]/, '');

/** Opens the person's payment app with the amount filled in where the app allows it. Zelle has no link, so it's copied instead. */
export function payLink(method: 'venmo' | 'cashapp' | 'paypal', handle: string, amount: number, cur: string, note: string) {
  const h = encodeURIComponent(clean(handle));
  const a = amount.toFixed(decimals(cur));
  if (method === 'venmo') return `https://venmo.com/${h}?txn=pay&amount=${a}&note=${encodeURIComponent(note)}`;
  if (method === 'cashapp') return `https://cash.app/$${h}/${a}`;
  return `https://paypal.me/${h}/${a}${cur}`;
}

/** Live exchange rates (trip currency per 1 unit of each currency). Free, no key; cached for the session. */
const rateCache = new Map<string, Promise<Record<string, number> | null>>();
export function fetchRates(tripCur: string): Promise<Record<string, number> | null> {
  if (!rateCache.has(tripCur)) {
    rateCache.set(tripCur, fetch(`https://open.er-api.com/v6/latest/${tripCur}`)
      .then((r) => r.json())
      .then((j) => {
        if (j?.result !== 'success' || !j.rates) return null;
        const out: Record<string, number> = {};
        for (const [k, v] of Object.entries(j.rates as Record<string, number>)) if (v > 0) out[k] = 1 / v;
        return out;
      })
      .catch(() => { rateCache.delete(tripCur); return null; }));
  }
  return rateCache.get(tripCur)!;
}

/** Local currency by country (ISO 3166 alpha-2, lowercase). Covers the usual travel spots; others fall back to the trip currency. */
const COUNTRY_CURRENCY: Record<string, string> = {
  us: 'USD', pr: 'USD', ec: 'USD', sv: 'USD', pa: 'USD', ca: 'CAD', mx: 'MXN', gt: 'GTQ', bz: 'BZD', hn: 'HNL', ni: 'NIO', cr: 'CRC',
  cu: 'CUP', do: 'DOP', jm: 'JMD', bs: 'BSD', bb: 'BBD', tt: 'TTD', ht: 'HTG', aw: 'AWG', cw: 'ANG',
  co: 'COP', ve: 'VES', pe: 'PEN', bo: 'BOB', cl: 'CLP', ar: 'ARS', uy: 'UYU', py: 'PYG', br: 'BRL',
  gb: 'GBP', ie: 'EUR', fr: 'EUR', es: 'EUR', pt: 'EUR', it: 'EUR', de: 'EUR', nl: 'EUR', be: 'EUR', lu: 'EUR', at: 'EUR', gr: 'EUR',
  fi: 'EUR', ee: 'EUR', lv: 'EUR', lt: 'EUR', sk: 'EUR', si: 'EUR', hr: 'EUR', mt: 'EUR', cy: 'EUR', mc: 'EUR', me: 'EUR', ad: 'EUR', va: 'EUR', sm: 'EUR',
  ch: 'CHF', li: 'CHF', no: 'NOK', se: 'SEK', dk: 'DKK', is: 'ISK', pl: 'PLN', cz: 'CZK', hu: 'HUF', ro: 'RON', bg: 'BGN', rs: 'RSD',
  al: 'ALL', ba: 'BAM', mk: 'MKD', tr: 'TRY', ua: 'UAH', ge: 'GEL', am: 'AMD',
  ma: 'MAD', eg: 'EGP', tn: 'TND', za: 'ZAR', ke: 'KES', tz: 'TZS', ng: 'NGN', gh: 'GHS', sn: 'XOF', rw: 'RWF', ug: 'UGX', na: 'NAD', bw: 'BWP', mu: 'MUR',
  ae: 'AED', sa: 'SAR', qa: 'QAR', om: 'OMR', jo: 'JOD', il: 'ILS', lb: 'LBP', in: 'INR', lk: 'LKR', np: 'NPR', mv: 'MVR',
  th: 'THB', vn: 'VND', kh: 'KHR', la: 'LAK', my: 'MYR', sg: 'SGD', id: 'IDR', ph: 'PHP', jp: 'JPY', kr: 'KRW', cn: 'CNY', hk: 'HKD', tw: 'TWD', mo: 'MOP',
  au: 'AUD', nz: 'NZD', fj: 'FJD', pf: 'XPF',
};
export const currencyFor = (countryCode: string | null | undefined) => (countryCode ? COUNTRY_CURRENCY[countryCode.toLowerCase()] ?? null : null);
