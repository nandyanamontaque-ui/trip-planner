import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, Pressable, Share as RNShare, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { fmtDate, parseDay, today } from '@/lib/dates';
import {
  balances, CATEGORIES, catIcon, customCat, isCustomCat, tripCats, type CatKey, CURRENCIES, TYPICAL_SPLIT, decimals, fetchRates, fmtMoney, payLink, round, settlePlan, splitEven, splitItems,
  currencyFor, EXPENSE_STATUSES, type Expense, type ExpenseStatus, type PayMethod, type ReceiptItem,
} from '@/lib/money';
import { guestInUse, personName, tripPeople } from '@/lib/people';
import { partySize } from '@/lib/party';
import { useColors } from '@/lib/theme';
import type { TripData, useTrip } from '@/lib/trip-data';

import { Avatar } from './avatar';
import { legForDate } from './bookings-view';
import { DateField } from './date-field';
import { BudgetComfort } from './budget-comfort';
import { TipSheet } from './tip-sheet';
import { Btn, Card, Field, IconBtn, T } from './ui';

type Api = ReturnType<typeof useTrip>;

const nameOf = personName;
const parseAmount = (s: string) => Number(s.replace(/[^0-9.,]/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.')) || 0;

const catLabel = (t: (k: string) => string, k: string) => (isCustomCat(k) ? k.slice(2) : t(`money.cat.${k}`));

export function MoneyView({ d, api }: { d: TripData; api: Api }) {
  const { t, i18n } = useTranslation();
  const catName = (k: string) => catLabel(t, k);
  const c = useColors();
  const lang = i18n.language;
  const cur = d.trip.currency ?? 'USD';
  const [rates, setRates] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState<{ id?: string } | null>(null);
  const [pickCur, setPickCur] = useState(false);
  const money = (n: number, k = cur) => fmtMoney(n, k, lang);

  const usedCurs = useMemo(() => [...new Set(d.settlements.map((s) => s.currency).filter((k) => k !== cur))], [d.settlements, cur]);
  useEffect(() => { if (usedCurs.length) fetchRates(cur).then((r) => r && setRates(r)); }, [cur, usedCurs.length]);

  const bal = balances(d.expenses, d.shares, d.settlements, cur, rates);
  const plan = settlePlan(bal, cur);
  const sumOf = (st: ExpenseStatus) => round(d.expenses.filter((e) => e.status === st).reduce((s, e) => s + e.amount * e.rate, 0), cur);
  const total = sumOf('paid');
  const booked = sumOf('booked');
  const planned = sumOf('planned');
  const paidIds = new Set(d.expenses.filter((e) => e.status === 'paid').map((e) => e.id));
  const mine = round(d.shares.filter((s) => s.user_id === d.me && paidIds.has(s.expense_id)).reduce((s, x) => s + x.amount * (d.expenses.find((e) => e.id === x.expense_id)?.rate ?? 1), 0), cur);
  // My share once booked and planned costs are paid too.
  const mineAll = round(d.shares.filter((s) => s.user_id === d.me).reduce((s, x) => s + x.amount * (d.expenses.find((e) => e.id === x.expense_id)?.rate ?? 1), 0), cur);
  const myBal = bal[d.me] ?? 0;
  const byCat = tripCats(d.trip.budget_split, d.expenses).map((k) => ({ k, v: d.expenses.filter((e) => e.category === k).reduce((s, e) => s + e.amount * e.rate, 0) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
  const me = d.members.find((m) => m.user_id === d.me)?.profiles;
  const noHandles = !me?.pay_venmo && !me?.pay_cashapp && !me?.pay_paypal && !me?.pay_zelle && !me?.pay_applecash && !me?.pay_cash;

  const days = [...new Set(d.expenses.map((e) => e.spent_on ?? ''))].sort().reverse();

  return (
    <View style={{ gap: 14 }}>
      {/* Summary */}
      <View style={{ backgroundColor: c.hero, borderRadius: 18, padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T variant="label" style={{ color: c.heroMute, flex: 1 }}>{t('money.total')}</T>
          <Pressable onPress={() => setPickCur(!pickCur)} accessibilityRole="button" accessibilityLabel={t('money.tripCurrency')}
            style={{ borderRadius: 14, borderWidth: 1, borderColor: '#ffffff40', paddingHorizontal: 10, minHeight: 30, justifyContent: 'center' }}>
            <T variant="label" style={{ color: c.heroInk }}>{cur} ▾</T>
          </Pressable>
        </View>
        <T style={{ color: c.heroInk, fontFamily: fonts.display, fontSize: 36, lineHeight: 42 }}>{money(total)}</T>
        {(booked > 0 || planned > 0) && (
          <T variant="small" style={{ color: c.heroMute, marginTop: -8 }}>
            {[t('money.tripTotal', { amount: money(round(total + booked + planned, cur)) }), booked > 0 && t('money.bookedSum', { amount: money(booked) }), planned > 0 && t('money.plannedSum', { amount: money(planned) })].filter(Boolean).join(' · ')}
          </T>
        )}
        {pickCur && (
          <View style={{ gap: 6 }}>
            <T variant="small" style={{ color: c.heroMute }}>{t('money.tripCurrencyHelp')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {CURRENCIES.map((k) => (
                <Pressable key={k} onPress={() => { api.setCurrency(k); setPickCur(false); }} accessibilityRole="button"
                  style={{ borderRadius: 14, paddingHorizontal: 10, minHeight: 32, justifyContent: 'center', backgroundColor: k === cur ? c.accent : '#ffffff14' }}>
                  <T variant="label" style={{ color: k === cur ? c.accentInk : c.heroInk }}>{k}</T>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1, backgroundColor: '#ffffff12', borderRadius: 12, padding: 10, gap: 2 }}>
            <T variant="label" style={{ color: c.heroMute }}>{mineAll > mine + 0.004 ? t('money.shareTrip') : t('money.yourShare')}</T>
            <T variant="bold" style={{ color: c.heroInk }}>{money(mineAll)}</T>
            {mineAll > mine + 0.004 && <T variant="label" style={{ color: c.heroMute, fontSize: 11 }}>{t('money.sharePaid', { amount: money(mine) })}</T>}
          </View>
          <View style={{ flex: 1, backgroundColor: myBal > 0.004 ? '#86a77f40' : myBal < -0.004 ? '#f1d77a33' : '#ffffff12', borderRadius: 12, padding: 10, gap: 2 }}>
            <T variant="label" style={{ color: c.heroMute }}>{myBal > 0.004 ? t('money.owedToYou') : myBal < -0.004 ? t('money.youOwe') : t('money.square')}</T>
            <T variant="bold" style={{ color: c.heroInk }}>{Math.abs(myBal) > 0.004 ? money(Math.abs(myBal)) : '✓'}</T>
          </View>
        </View>
        {byCat.length > 0 && (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: '#ffffff14' }}>
              {byCat.map((x, i) => <View key={x.k} style={{ flex: x.v, backgroundColor: ['#f1d77a', '#86a77f', '#e08a5b', '#7fa8c9', '#c79bd3', '#bccbd6'][i % 6] }} />)}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {byCat.map((x) => <T key={x.k} variant="label" style={{ color: c.heroMute }}>{catIcon(x.k)} {catName(x.k)} {money(x.v)}</T>)}
            </View>
          </View>
        )}
      </View>

      <TripBudget d={d} api={api} paid={total} booked={booked} planned={planned} />
      <BudgetComfort d={d} spentEach={partySize(d) <= 1 ? mine || total : round(total / partySize(d), cur)} />
      <Converter d={d} />
      <TipSheet legs={d.legs} />

      {/* Settle up */}
      {d.expenses.length > 0 && (
        <View style={{ gap: 8 }}>
          <T variant="h3">{t('money.settleUp')}</T>
          {plan.length === 0
            ? <Card><T>✓ {t('money.allSquare')}</T></Card>
            : plan.map((p) => <SettleRow key={`${p.from}-${p.to}`} d={d} api={api} p={p} cur={cur} />)}
        </View>
      )}

      {/* Add / list */}
      {editing && !editing.id
        ? <ExpenseForm d={d} onDone={() => setEditing(null)} api={api} />
        : <Btn title={`+ ${t('money.add')}`} onPress={() => setEditing({})} style={{ alignSelf: 'flex-start' }} />}
      <Travelers d={d} api={api} />
      {d.expenses.length === 0 && !editing && <Card style={{ borderStyle: 'dashed' }}><T style={{ color: c.mute }}>{t('money.empty')}</T></Card>}

      {days.map((day) => (
        <View key={day || 'none'} style={{ gap: 8 }}>
          <T variant="label" style={{ color: c.mute, marginTop: 4 }}>{day ? fmtDate(parseDay(day), lang, { weekday: 'long', month: 'short', day: 'numeric' }) : t('money.noDate')}</T>
          {d.expenses.filter((e) => (e.spent_on ?? '') === day).map((e) => editing?.id === e.id
            ? <ExpenseForm key={e.id} d={d} api={api} init={e} onDone={() => setEditing(null)} />
            : <ExpenseRow key={e.id} d={d} e={e} cur={cur} onEdit={() => setEditing({ id: e.id })} onRemove={() => api.removeExpense(e.id)} />)}
        </View>
      ))}

      {d.settlements.some((x) => x.status === 'pending') && (
        <View style={{ gap: 8 }}>
          <T variant="label" style={{ color: c.mute, marginTop: 4 }}>{t('money.pendingTitle')}</T>
          {d.settlements.filter((x) => x.status === 'pending').map((s) => (
            <Card key={s.id} style={{ gap: 8, borderLeftWidth: 6, borderLeftColor: c.sun }}>
              <T>{t('money.paidLine', { from: nameOf(d, s.from_user), to: nameOf(d, s.to_user), amount: money(s.amount, s.currency) })}{s.method ? ` · ${t(`money.method.${s.method}`)}` : ''}</T>
              {s.to_user === d.me ? (
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Btn small title={`✓ ${t('money.confirm')}`} onPress={() => api.confirmSettlement(s.id)} />
                  <Btn small kind="quiet" title={t('money.notReceived')} onPress={() => api.removeSettlement(s.id)} />
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <T variant="small" style={{ color: c.mute, flex: 1 }}>⏳ {t('money.waiting', { name: nameOf(d, s.to_user) })}</T>
                  {s.from_user === d.me && <Btn small kind="quiet" title={t('money.cancel')} onPress={() => api.removeSettlement(s.id)} />}
                </View>
              )}
            </Card>
          ))}
        </View>
      )}

      {d.settlements.some((x) => x.status !== 'pending') && (
        <View style={{ gap: 6 }}>
          <T variant="label" style={{ color: c.mute, marginTop: 4 }}>{t('money.paidBack')}</T>
          {d.settlements.filter((x) => x.status !== 'pending').map((s) => (
            <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T variant="small" style={{ flex: 1 }}>✓ {t('money.paidLine', { from: nameOf(d, s.from_user), to: nameOf(d, s.to_user), amount: money(s.amount, s.currency) })}{s.method ? ` · ${t(`money.method.${s.method}`)}` : ''}</T>
              {s.to_user === d.me && <IconBtn glyph="✕" label={t('money.undo')} onPress={() => api.removeSettlement(s.id)} />}
            </View>
          ))}
        </View>
      )}

      <PayHandles d={d} api={api} nudge={noHandles} />
    </View>
  );
}

function ExpenseRow({ d, e, cur, onEdit, onRemove }: { d: TripData; e: Expense; cur: string; onEdit: () => void; onRemove: () => void }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [arm, setArm] = useState(false);
  useEffect(() => { if (!arm) return; const x = setTimeout(() => setArm(false), 4000); return () => clearTimeout(x); }, [arm]);
  const parts = d.shares.filter((s) => s.expense_id === e.id);
  const myPart = parts.find((s) => s.user_id === d.me)?.amount ?? 0;
  const money = (n: number, k: string) => fmtMoney(n, k, i18n.language);
  const all = tripPeople(d);
  const everyone = all.length > 1 && parts.length === all.length;
  const who = parts.map((x) => (x.user_id === d.me ? t('money.you') : nameOf(d, x.user_id)));
  const splitText = e.split === 'none' ? `🎁 ${t('money.notSplit')}` : everyone ? t('money.splitAll') : who.length <= 3 ? t('money.splitWith', { names: who.join(', ') }) : t('money.splitSome', { count: parts.length });
  return (
    <Card style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.soft, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontSize: 18, lineHeight: 24 }}>{catIcon(e.category)}</T>
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="bold">{e.title}</T>
          <T variant="small" style={{ color: c.mute }}>
            {e.status === 'paid'
              ? t('money.paidBy', { name: e.paid_by === d.me ? t('money.you') : nameOf(d, e.paid_by) })
              : e.paid_by === d.me ? t(e.status === 'booked' ? 'money.bookedByYou' : 'money.willPayYou')
              : t(e.status === 'booked' ? 'money.bookedBy' : 'money.willPay', { name: nameOf(d, e.paid_by) })}
            {' · '}{splitText}
          </T>
          {e.status !== 'paid' && (
            <View style={{ alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: e.status === 'planned' ? c.soft : '#f1d77a55', marginTop: 2 }}>
              <T variant="label">{t(`money.status.${e.status}`)}</T>
            </View>
          )}
          {!!e.notes && e.split !== 'amounts' && <T variant="small" style={{ color: c.mute, marginTop: 2 }}>{e.notes}</T>}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T variant="bold">{money(e.amount, e.currency)}</T>
          {e.currency !== cur && <T variant="label" style={{ color: c.mute }}>≈ {money(e.amount * e.rate, cur)}</T>}
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <T variant="small" style={{ color: c.mute, flex: 1 }}>{myPart > 0 ? t('money.yourPart', { amount: money(myPart, e.currency) }) : t('money.notInIt')}</T>
        <IconBtn glyph="✎" label={t('money.edit')} onPress={onEdit} />
        <IconBtn glyph={arm ? '!' : '✕'} label={arm ? t('money.removeSure') : t('money.remove')} onPress={() => (arm ? onRemove() : setArm(true))} />
      </View>
    </Card>
  );
}

function ExpenseForm({ d, api, init, onDone }: { d: TripData; api: Api; init?: Expense; onDone: () => void }) {
  const { t, i18n } = useTranslation();
  const catName = (k: string) => catLabel(t, k);
  const c = useColors();
  const tripCur = d.trip.currency ?? 'USD';
  const everyone = tripPeople(d);
  const people = everyone.map((x) => x.id);
  const pname = (id: string) => (id === d.me ? t('money.you') : nameOf(d, id));
  const initParts = init ? Object.fromEntries(d.shares.filter((s) => s.expense_id === init.id).map((s) => [s.user_id, s.amount])) : {};
  const [title, setTitle] = useState(init?.title ?? '');
  const [amount, setAmount] = useState(init ? String(init.amount) : '');
  const localCur = () => {
    const legId = legForDate(d, today()) ?? legForDate(d, d.trip.start_date);
    return currencyFor(d.legs.find((l) => l.id === legId)?.country_code) ?? tripCur;
  };
  const [currency, setCurrency] = useState(init?.currency ?? localCur());
  const [rate, setRate] = useState(init ? String(init.rate) : '1');
  const [rateAuto, setRateAuto] = useState(!init);
  const [category, setCategory] = useState<CatKey>(init?.category ?? 'food');
  const [paidBy, setPaidBy] = useState(init?.paid_by ?? d.me);
  const [split, setSplit] = useState<'equal' | 'amounts' | 'items' | 'none'>(init?.split ?? 'equal');
  const [status, setStatus] = useState<ExpenseStatus>(init?.status ?? 'paid');
  const [notes, setNotes] = useState(init && init.split !== 'amounts' ? init.notes ?? '' : '');
  const [items, setItems] = useState<ReceiptItem[]>([{ name: '', amount: '', who: people }]);
  const [extra, setExtra] = useState('');
  const [among, setAmong] = useState<string[]>(init ? Object.keys(initParts) : people);
  const [exact, setExact] = useState<Record<string, string>>(Object.fromEntries(Object.entries(initParts).map(([u, a]) => [u, String(a)])));
  const [day, setDay] = useState(init?.spent_on ?? today());
  const [moreCur, setMoreCur] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (currency === tripCur) { setRate('1'); return; }
    if (!rateAuto) return;
    fetchRates(tripCur).then((r) => { if (r?.[currency]) setRate(String(Number(r[currency].toPrecision(6)))); });
  }, [currency, tripCur, rateAuto]);

  const itemsSub = round(items.reduce((a, it) => a + parseAmount(it.amount), 0), currency);
  const total = split === 'items' ? round(itemsSub + parseAmount(extra), currency) : parseAmount(amount);
  const setItem = (i: number, patch: Partial<ReceiptItem>) => setItems(items.map((it, k) => (k === i ? { ...it, ...patch } : it)));
  const exactSum = round(Object.values(exact).reduce((s, v) => s + parseAmount(v), 0), currency);
  const left = round(total - exactSum, currency);
  const money = (n: number, k = currency) => fmtMoney(n, k, i18n.language);

  const pill = (on: boolean, text: string, onPress: () => void, key: string) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ borderWidth: 1, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.hero : c.card, borderRadius: 20, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' }}>
      <T variant="label" style={{ color: on ? c.heroInk : c.ink }}>{text}</T>
    </Pressable>
  );
  const label = (s: string) => <T variant="label" style={{ color: c.mute, marginTop: 4 }}>{s}</T>;

  const save = () => {
    if (!title.trim()) return setErr(t('money.needTitle'));
    if (total <= 0) return setErr(t('money.needAmount'));
    const r = Number(rate);
    if (!(r > 0)) return setErr(t('money.needRate'));
    let parts: Record<string, number>;
    if (title.trim().length > 200) return setErr(t('money.titleLong'));
    if (split === 'none') {
      parts = { [paidBy]: round(total, currency) };
    } else if (split === 'equal') {
      if (!among.length) return setErr(t('money.needPeople'));
      parts = splitEven(total, among, currency);
    } else if (split === 'items') {
      const used = items.filter((it) => parseAmount(it.amount) > 0);
      if (!used.length) return setErr(t('money.needAmount'));
      if (used.some((it) => !it.who.length)) return setErr(t('money.itemNeedsPeople'));
      parts = splitItems(used.map((it) => ({ amount: parseAmount(it.amount), who: it.who })), parseAmount(extra), currency);
    } else {
      if (Math.abs(left) >= 1 / 10 ** decimals(currency)) return setErr(t('money.mustAddUp', { left: money(left) }));
      parts = Object.fromEntries(Object.entries(exact).map(([u, v]) => [u, round(parseAmount(v), currency)]));
    }
    api.saveExpense({
      title, category, amount: round(total, currency), currency, rate: currency === tripCur ? 1 : r, paid_by: paidBy,
      spent_on: day || null, split: split === 'items' ? 'amounts' : split, status,
      notes: split === 'items' ? items.filter((it) => parseAmount(it.amount) > 0).map((it) => `${it.name.trim() || '?'} ${it.amount}`).join(', ').slice(0, 500) : notes.trim().slice(0, 1000) || null, leg_id: null,
    }, parts, init?.id);
    onDone();
  };

  const curChoices = [...new Set([tripCur, currency, ...CURRENCIES.slice(0, moreCur ? undefined : 5)])];

  return (
    <Card style={{ gap: 8, borderColor: c.hero }}>
      <Field value={title} onChangeText={(v) => { setTitle(v); setErr(null); }} placeholder={t('money.titlePh')} accessibilityLabel={t('money.what')} maxLength={200} />
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        {split === 'items' ? (
          <T style={{ flex: 1, fontSize: 22, fontFamily: fonts.bodyBold, paddingVertical: 8 }}>{money(total)}</T>
        ) : (
          <Field value={amount} onChangeText={(v) => { setAmount(v); setErr(null); }} placeholder="0.00" keyboardType="decimal-pad"
            accessibilityLabel={t('money.amount')} style={{ flex: 1, minWidth: 0, fontSize: 22, fontFamily: fonts.bodyBold }} />
        )}
        <T variant="bold">{currency}</T>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {curChoices.map((k) => pill(currency === k, k, () => { setCurrency(k); setRateAuto(true); }, k))}
        {!moreCur && pill(false, '…', () => setMoreCur(true), 'more')}
      </View>
      {currency !== tripCur && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <T variant="small" style={{ color: c.mute }}>1 {currency} =</T>
          <Field value={rate} onChangeText={(v) => { setRate(v.replace(',', '.')); setRateAuto(false); }} keyboardType="decimal-pad"
            accessibilityLabel={t('money.rate')} style={{ width: 120, minHeight: 36 }} />
          <T variant="small" style={{ color: c.mute }}>{tripCur}{total > 0 && Number(rate) > 0 ? ` · ≈ ${money(total * Number(rate), tripCur)}` : ''}</T>
        </View>
      )}

      {label(t('money.category'))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {tripCats(d.trip.budget_split, d.expenses).map((k) => pill(category === k, `${catIcon(k)} ${catName(k)}`, () => setCategory(k), k))}
      </View>

      {label(t('money.whoPaid'))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {everyone.map((m) => pill(paidBy === m.id, pname(m.id), () => setPaidBy(m.id), m.id))}
      </View>

      {label(t('money.split'))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {pill(split === 'equal', t('money.equal'), () => setSplit('equal'), 'eq')}
        {pill(split === 'amounts', t('money.exact'), () => setSplit('amounts'), 'ex')}
        {!init && pill(split === 'items', `🧾 ${t('money.byItem')}`, () => setSplit('items'), 'it')}
        {pill(split === 'none', `🎁 ${t('money.notSplit')}`, () => setSplit('none'), 'no')}
      </View>
      {split === 'items' ? (
        <View style={{ gap: 10 }}>
          <T variant="small" style={{ color: c.mute }}>{t('money.byItemHelp')}</T>
          {items.map((it, i) => (
            <View key={i} style={{ gap: 6, backgroundColor: c.soft, borderRadius: 12, padding: 10 }}>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Field value={it.name} onChangeText={(v) => setItem(i, { name: v })} placeholder={t('money.itemPh')} accessibilityLabel={t('money.itemName')} style={{ flex: 1, minWidth: 0, minHeight: 38 }} />
                <Field value={it.amount} onChangeText={(v) => { setItem(i, { amount: v }); setErr(null); }} placeholder="0" keyboardType="decimal-pad" accessibilityLabel={t('money.amount')} style={{ width: 90, minHeight: 38 }} />
                {items.length > 1 && (
                  <Pressable onPress={() => setItems(items.filter((_, k) => k !== i))} accessibilityRole="button" accessibilityLabel={t('money.removeItem')} hitSlop={8}>
                    <T variant="bold" style={{ color: c.mute }}>✕</T>
                  </Pressable>
                )}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {everyone.map((m) => pill(it.who.includes(m.id), `${it.who.includes(m.id) ? '✓ ' : ''}${pname(m.id)}`,
                  () => setItem(i, { who: it.who.includes(m.id) ? it.who.filter((x) => x !== m.id) : [...it.who, m.id] }), m.id))}
              </View>
            </View>
          ))}
          <Btn kind="ghost" small title={`+ ${t('money.addItem')}`} onPress={() => setItems([...items, { name: '', amount: '', who: people }])} style={{ alignSelf: 'flex-start' }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T style={{ flex: 1 }}>{t('money.taxTip')}</T>
            <Field value={extra} onChangeText={setExtra} placeholder="0" keyboardType="decimal-pad" accessibilityLabel={t('money.taxTip')} style={{ width: 90, minHeight: 38 }} />
          </View>
          {total > 0 && (() => {
            const used = items.filter((x) => parseAmount(x.amount) > 0 && x.who.length);
            const parts = splitItems(used.map((x) => ({ amount: parseAmount(x.amount), who: x.who })), parseAmount(extra), currency);
            return (
              <View style={{ gap: 4 }}>
                {everyone.filter((m) => parts[m.id]).map((m) => (
                  <View key={m.id} style={{ flexDirection: 'row' }}>
                    <T style={{ flex: 1 }}>{pname(m.id)}</T>
                    <T variant="bold">{money(parts[m.id])}</T>
                  </View>
                ))}
              </View>
            );
          })()}
        </View>
      ) : split === 'none' ? (
        <T variant="small" style={{ color: c.mute }}>{t('money.notSplitHelp', { name: pname(paidBy) })}</T>
      ) : split === 'equal' ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {everyone.map((m) => pill(among.includes(m.id), `${among.includes(m.id) ? '✓ ' : ''}${pname(m.id)}`,
              () => setAmong(among.includes(m.id) ? among.filter((x) => x !== m.id) : [...among, m.id]), m.id))}
          </View>
          {total > 0 && among.length > 0 && <T variant="small" style={{ color: c.mute }}>{t('money.each', { amount: money(total / among.length) })}</T>}
        </>
      ) : (
        <View style={{ gap: 6 }}>
          {everyone.map((m) => (
            <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Avatar id={m.id} name={m.name} size={26} />
              <T style={{ flex: 1 }}>{pname(m.id)}</T>
              <Field value={exact[m.id] ?? ''} onChangeText={(v) => setExact({ ...exact, [m.id]: v })} placeholder="0" keyboardType="decimal-pad"
                accessibilityLabel={`${m.name} ${t('money.amount')}`} style={{ width: 110, minHeight: 38 }} />
            </View>
          ))}
          <T variant="small" style={{ color: Math.abs(left) < 0.005 ? c.sage : c.danger }}>
            {Math.abs(left) < 0.005 ? `✓ ${t('money.addsUp')}` : t('money.left', { amount: money(left) })}
          </T>
        </View>
      )}

      {label(t('money.statusLabel'))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {EXPENSE_STATUSES.map((k) => pill(status === k, t(`money.status.${k}`), () => {
          setStatus(k);
          // Booking or planning ahead: don't stamp it with today's date when the trip hasn't started.
          if (!init && k !== 'paid' && day === today() && today() < d.trip.start_date) setDay(d.trip.dates_set === false ? '' : d.trip.start_date);
        }, k))}
      </View>
      {status !== 'paid' && <T variant="small" style={{ color: c.mute }}>{t('money.statusHelp')}</T>}

      {label(t('money.when'))}
      <DateField value={day} label={t('money.when')} onChange={setDay} />
      {split !== 'items' && (
        <>
          {label(t('money.notes'))}
          <Field value={notes} onChangeText={setNotes} placeholder={t('money.notesPh')} accessibilityLabel={t('money.notes')} multiline maxLength={1000} style={{ minHeight: 60 }} />
        </>
      )}
      {err && <T variant="small" style={{ color: c.danger }}>{err}</T>}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
        <Btn title={t('common.save')} onPress={save} />
        <Btn kind="ghost" title={t('common.cancel')} onPress={onDone} />
      </View>
      {currency !== tripCur && <T variant="label" style={{ color: c.mute }}>{t('money.ratesCredit')}</T>}
    </Card>
  );
}

function SettleRow({ d, api, p, cur }: { d: TripData; api: Api; p: { from: string; to: string; amount: number }; cur: string }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [copied, setCopied] = useState(false);
  const to = d.members.find((m) => m.user_id === p.to)?.profiles;
  const iPay = p.from === d.me;
  const pending = d.settlements.some((x) => x.status === 'pending' && x.from_user === p.from && x.to_user === p.to);
  const amount = fmtMoney(p.amount, cur, i18n.language);
  const note = `${d.trip.name} · Sendera`;
  const done = (method: PayMethod | null) => api.recordSettlement({ from_user: p.from, to_user: p.to, amount: p.amount, currency: cur, method });
  const [copiedApple, setCopiedApple] = useState(false);
  const copy = async (text: string, mark: (v: boolean) => void) => {
    if (Platform.OS === 'web' && navigator.clipboard) await navigator.clipboard.writeText(text);
    else await RNShare.share({ message: text });
    mark(true); setTimeout(() => mark(false), 2000);
  };
  const copyZelle = () => to?.pay_zelle && copy(to.pay_zelle, setCopied);
  // Apple Cash has no payment link, so on an iPhone open Messages to them (Apple Cash lives there), elsewhere copy their number or email.
  const appleCash = () => {
    const h = to?.pay_applecash;
    if (!h) return;
    if (Platform.OS === 'ios') Linking.openURL(`sms:${h.replace(/[^\d+@.\w-]/g, '')}&body=${encodeURIComponent(`${amount} · ${note}`)}`);
    else copy(h, setCopiedApple);
  };
  const apps = cur === 'USD'
    ? (['venmo', 'cashapp', 'paypal'] as const).filter((m) => to?.[`pay_${m}`])
    : (['paypal'] as const).filter((m) => to?.pay_paypal);

  return (
    <Card style={{ gap: 8, borderLeftWidth: 6, borderLeftColor: iPay ? c.accent : p.to === d.me ? c.sage : c.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Avatar id={p.from} name={nameOf(d, p.from)} size={30} />
        <T style={{ color: c.mute }}>→</T>
        <Avatar id={p.to} name={nameOf(d, p.to)} size={30} />
        <T style={{ flex: 1 }}>
          {iPay ? t('money.youPay', { name: nameOf(d, p.to) }) : p.to === d.me ? t('money.paysYou', { name: nameOf(d, p.from) }) : t('money.pays', { from: nameOf(d, p.from), to: nameOf(d, p.to) })}
        </T>
        <T variant="bold">{amount}</T>
      </View>
      {iPay && (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {apps.map((m) => <Btn key={m} small title={`${t(`money.method.${m}`)} ↗`} onPress={() => Linking.openURL(payLink(m, to![`pay_${m}`]!, p.amount, cur, note))} />)}
          {!!to?.pay_zelle && <Btn small kind="ghost" title={copied ? t('money.copied') : `Zelle: ${to.pay_zelle}`} onPress={copyZelle} />}
          {!!to?.pay_applecash && cur === 'USD' && <Btn small kind="ghost" title={copiedApple ? t('money.copied') : Platform.OS === 'ios' ? `${t('money.method.applecash')} ↗` : `${t('money.method.applecash')}: ${to.pay_applecash}`} onPress={appleCash} />}
          {!apps.length && !to?.pay_zelle && !to?.pay_applecash && <T variant="small" style={{ color: c.mute }}>{t('money.noHandles', { name: nameOf(d, p.to) })}</T>}
        </View>
      )}
      {to?.pay_cash && iPay && <T variant="small" style={{ color: c.mute }}>💵 {t('money.takesCash', { name: nameOf(d, p.to) })}</T>}
      {pending
        ? <T variant="small" style={{ color: c.mute }}>⏳ {t('money.waiting', { name: nameOf(d, p.to) })}</T>
        : (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Btn small kind="ghost" title={`✓ ${p.to === d.me ? t('money.gotPaid') : t('money.markPaid')}`} onPress={() => done(iPay && apps.length === 1 ? apps[0] : null)} />
            <Btn small kind="quiet" title={p.to === d.me ? t('money.gotCash') : t('money.paidCash')} onPress={() => done('cash')} />
          </View>
        )}
    </Card>
  );
}

function PayHandles({ d, api, nudge }: { d: TripData; api: Api; nudge: boolean }) {
  const { t } = useTranslation();
  const c = useColors();
  const me = d.members.find((m) => m.user_id === d.me)?.profiles;
  const [open, setOpen] = useState(false);
  const [h, setH] = useState({ pay_venmo: me?.pay_venmo ?? '', pay_cashapp: me?.pay_cashapp ?? '', pay_zelle: me?.pay_zelle ?? '', pay_paypal: me?.pay_paypal ?? '', pay_applecash: me?.pay_applecash ?? '' });
  const [cash, setCash] = useState(!!me?.pay_cash);
  const [saved, setSaved] = useState(false);
  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button"
        style={{ backgroundColor: nudge ? c.soft : 'transparent', borderRadius: 12, padding: nudge ? 12 : 4, borderLeftWidth: nudge ? 4 : 0, borderLeftColor: c.accent }}>
        <T variant="label">💸 {nudge ? t('money.handlesNudge') : t('money.handlesEdit')}</T>
      </Pressable>
    );
  }
  const row = (k: keyof typeof h, label: string, ph: string) => (
    <View key={k} style={{ gap: 4 }}>
      <T variant="label" style={{ color: c.mute }}>{label}</T>
      <Field value={h[k]} onChangeText={(v) => { setH({ ...h, [k]: v }); setSaved(false); }} placeholder={ph} autoCapitalize="none" accessibilityLabel={label} />
    </View>
  );
  return (
    <Card style={{ gap: 8 }}>
      <T variant="bold">💸 {t('money.handlesTitle')}</T>
      <T variant="small" style={{ color: c.mute }}>{t('money.handlesHelp')}</T>
      {row('pay_venmo', 'Venmo', '@your-name')}
      {row('pay_cashapp', 'Cash App', '$yourtag')}
      {row('pay_zelle', 'Zelle', t('money.zellePh'))}
      {row('pay_paypal', 'PayPal', 'paypal.me/yourname')}
      {row('pay_applecash', 'Apple Cash', t('money.applePh'))}
      <Pressable onPress={() => { setCash(!cash); setSaved(false); }} accessibilityRole="checkbox" accessibilityState={{ checked: cash }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
        <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: cash ? c.hero : c.line, backgroundColor: cash ? c.hero : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {cash && <T variant="label" style={{ color: c.heroInk }}>✓</T>}
        </View>
        <T>💵 {t('money.cashOk')}</T>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn title={saved ? `✓ ${t('money.saved')}` : t('common.save')} onPress={() => {
          const v = (s: string) => s.trim().replace(/^https?:\/\/(www\.)?paypal\.me\//i, '').replace(/^paypal\.me\//i, '') || null;
          api.savePayHandles({ pay_venmo: v(h.pay_venmo), pay_cashapp: v(h.pay_cashapp), pay_zelle: v(h.pay_zelle), pay_paypal: v(h.pay_paypal), pay_applecash: v(h.pay_applecash), pay_cash: cash });
          setSaved(true);
        }} />
        <Btn kind="ghost" title={t('ai.close')} onPress={() => setOpen(false)} />
      </View>
    </Card>
  );
}

/** Quick converter between the local money where your stops are and your trip currency. */
function Converter({ d }: { d: TripData }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const tripCur = d.trip.currency ?? 'USD';
  const locals = [...new Set(d.legs.map((l) => currencyFor(l.country_code)).filter((k): k is string => !!k && k !== tripCur))];
  const [local, setLocal] = useState(locals[0] ?? '');
  const [amt, setAmt] = useState('');
  const [flip, setFlip] = useState(false);
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  useEffect(() => { if (locals.length) fetchRates(tripCur).then(setRates); }, [tripCur, locals.length]);
  if (!locals.length) return null;
  const cur = locals.includes(local) ? local : locals[0];
  const rate = rates?.[cur];
  const from = flip ? tripCur : cur, to = flip ? cur : tripCur;
  const n = parseAmount(amt);
  const out = rate ? (flip ? n / rate : n * rate) : null;
  const quick = (flip ? [10, 20, 50, 100] : [1, 5, 10, 50, 100].map((x) => x / (rate ?? 1))).map((x) => round(x, from));
  const nice = (x: number) => { const p = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, x))) - 1); return Math.round(x / p) * p; };
  return (
    <Card style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <T variant="bold" style={{ flex: 1 }}>💱 {t('money.converter')}</T>
        {locals.length > 1 && locals.map((k) => (
          <Pressable key={k} onPress={() => setLocal(k)} accessibilityRole="button" accessibilityState={{ selected: k === cur }}
            style={{ borderRadius: 14, paddingHorizontal: 10, minHeight: 30, justifyContent: 'center', backgroundColor: k === cur ? c.hero : c.soft }}>
            <T variant="label" style={{ color: k === cur ? c.heroInk : c.ink }}>{k}</T>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Field value={amt} onChangeText={setAmt} placeholder="0" keyboardType="decimal-pad" accessibilityLabel={`${t('money.amount')} ${from}`}
          style={{ flex: 1, minWidth: 0, fontSize: 20, fontFamily: fonts.bodyBold }} />
        <T variant="bold" style={{ width: 40 }}>{from}</T>
        <IconBtn glyph="⇄" label={t('money.swap')} onPress={() => setFlip(!flip)} />
      </View>
      <T style={{ fontFamily: fonts.display, fontSize: 26, lineHeight: 32 }}>
        {out == null ? t('common.loading') : `≈ ${fmtMoney(out, to, i18n.language)}`}
      </T>
      {rate && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {quick.map((q) => {
            const v = flip ? q : nice(q);
            return (
              <Pressable key={v} onPress={() => setAmt(String(v))} accessibilityRole="button"
                style={{ borderRadius: 14, paddingHorizontal: 10, minHeight: 30, justifyContent: 'center', backgroundColor: c.soft }}>
                <T variant="label">{fmtMoney(v, from, i18n.language)} = {fmtMoney(flip ? v / rate : v * rate, to, i18n.language)}</T>
              </Pressable>
            );
          })}
        </View>
      )}
      <T variant="label" style={{ color: c.mute }}>{t('money.ratesBy')}</T>
    </Card>
  );
}

/** The trip's money goal, optionally split by category (flights, stays, food...), against what's paid, booked and planned. */
function TripBudget({ d, api, paid, booked, planned }: { d: TripData; api: Api; paid: number; booked: number; planned: number }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const cur = d.trip.currency ?? 'USD';
  const split = d.trip.budget_split ?? {};
  const goal = d.trip.budget ? Number(d.trip.budget) : null;
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState('');
  const [parts, setParts] = useState<Record<string, string>>({});
  const [newCat, setNewCat] = useState('');
  const money = (n: number) => fmtMoney(n, cur, i18n.language);
  const catName = (k: string) => catLabel(t, k);
  const startEdit = () => {
    setVal(goal ? String(goal) : '');
    setParts(Object.fromEntries(Object.entries(split).map(([k, v]) => [k, String(v)])));
    setEdit(true);
  };

  if (edit) {
    const nums = Object.fromEntries(Object.keys(parts).map((k) => [k, parseAmount(parts[k] ?? '')]).filter(([, v]) => (v as number) > 0)) as Record<string, number>;
    const assigned = round(Object.values(nums).reduce((x, y) => x + y, 0), cur);
    const typed = parseAmount(val);
    const total = typed > 0 ? typed : assigned;
    const suggest = () => {
      if (!(typed > 0)) return;
      setParts(Object.fromEntries(Object.entries(TYPICAL_SPLIT).map(([k, f]) => [k, String(round(typed * (f as number), cur))])));
    };
    const addCat = () => {
      const name = newCat.trim();
      if (!name) return;
      const builtIn = CATEGORIES.find((k) => t(`money.cat.${k}`).toLowerCase() === name.toLowerCase());
      const k = builtIn ?? customCat(name);
      setParts((p) => ({ ...p, [k]: p[k] ?? '' }));
      setNewCat('');
    };
    const save = () => {
      // Keep a custom category even at 0, so it stays pickable for expenses.
      const keep = { ...Object.fromEntries(Object.keys(parts).filter(isCustomCat).map((k) => [k, 0])), ...nums };
      const has = Object.keys(keep).length > 0;
      api.setBudget(total > 0 ? total : null, has ? keep : null);
      setEdit(false);
    };
    return (
      <Card style={{ gap: 10 }}>
        <T variant="bold">🎯 {t('money.budgetTitle')}</T>
        <T variant="small" style={{ color: c.mute }}>{t('money.budgetHelp')}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Field value={val} onChangeText={setVal} placeholder={t('money.budgetTotalPh')} keyboardType="decimal-pad" accessibilityLabel={t('money.budgetTitle')} style={{ flex: 1, minWidth: 0 }} />
          <T variant="bold">{cur}</T>
        </View>
        <View style={{ gap: 4, marginTop: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <T variant="bold" style={{ flex: 1, minWidth: 160 }}>{t('money.budgetSplit')}</T>
            {typed > 0 && <Btn small kind="ghost" title={t('money.budgetSuggest')} onPress={suggest} />}
          </View>
          <T variant="small" style={{ color: c.mute }}>{t('money.budgetSplitHelp')}</T>
        </View>
        {[...new Set([...tripCats(split, d.expenses), ...(Object.keys(parts) as CatKey[])])].map((k) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <T style={{ fontSize: 18, width: 26 }}>{catIcon(k)}</T>
            <T variant="small" style={{ flex: 1, minWidth: 0 }} numberOfLines={1}>{catName(k)}</T>
            <Field value={parts[k] ?? ''} onChangeText={(v) => setParts((p) => ({ ...p, [k]: v }))} placeholder="0" keyboardType="decimal-pad"
              accessibilityLabel={catName(k)} style={{ width: 110 }} />
            {isCustomCat(k) && !d.expenses.some((e) => e.category === k) && (
              <IconBtn glyph="✕" label={t('money.catRemove', { name: catName(k) })} onPress={() => setParts((p) => { const n = { ...p }; delete n[k]; return n; })} />
            )}
          </View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T style={{ fontSize: 18, width: 26 }}>🏷️</T>
          <Field value={newCat} onChangeText={setNewCat} placeholder={t('money.catNewPh')} accessibilityLabel={t('money.catNewPh')} maxLength={30}
            onSubmitEditing={addCat} style={{ flex: 1, minWidth: 0 }} />
          <Btn small kind="ghost" title={t('money.catAdd')} onPress={addCat} disabled={!newCat.trim()} />
        </View>
        {assigned > 0 && (
          <T variant="small" style={{ color: typed > 0 && assigned > typed ? c.danger : c.mute }}>
            {typed > 0 && assigned > typed ? t('money.budgetOverAssigned', { amount: money(round(assigned - typed, cur)) })
              : typed > 0 && assigned < typed ? `${t('money.budgetAssigned', { a: money(assigned), b: money(typed) })}. ${t('money.budgetUnassigned', { amount: money(round(typed - assigned, cur)) })}`
              : t('money.budgetAssigned', { a: money(assigned), b: money(total) })}
          </T>
        )}
        {typed > 0 && assigned < typed && (() => {
          // One tap to put what's left into a category, so the whole budget is assigned.
          const rest = round(typed - assigned, cur);
          const emergency = customCat(t('money.emergencyFund'));
          const targets = [...new Set([...(Object.keys(nums) as CatKey[]), 'other' as CatKey, emergency])];
          const give = (k: string) => setParts((p) => ({ ...p, [k]: String(round(parseAmount(p[k] ?? '') + rest, cur)) }));
          return (
            <View style={{ gap: 6 }}>
              <T variant="small" style={{ color: c.mute }}>{t('money.putRest', { amount: money(rest) })}</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {targets.map((k) => (
                  <Pressable key={k} onPress={() => give(k)} accessibilityRole="button" accessibilityLabel={t('money.putRestInto', { amount: money(rest), name: catName(k) })}
                    style={{ borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingHorizontal: 10, minHeight: 32, justifyContent: 'center' }}>
                    <T variant="label" style={{ fontSize: 12 }}>+ {catIcon(k)} {catName(k)}</T>
                  </Pressable>
                ))}
              </View>
            </View>
          );
        })()}
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Btn title={t('common.save')} onPress={save} />
          <Btn kind="ghost" title={t('common.cancel')} onPress={() => setEdit(false)} />
          {!!goal && <Btn kind="quiet" title={t('money.budgetRemove')} onPress={() => { api.setBudget(null, null); setEdit(false); }} />}
        </View>
      </Card>
    );
  }
  if (!goal) {
    return (
      <Pressable onPress={startEdit} accessibilityRole="button"
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.accent, borderRadius: 16, padding: 14, opacity: pressed ? 0.85 : 1 })}>
        <T style={{ fontSize: 26 }}>🎯</T>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="bold" style={{ color: c.accentInk }}>{t('money.budgetSet')}</T>
          <T variant="small" style={{ color: c.accentInk }}>{t('money.budgetSetSub')}</T>
        </View>
        <T variant="bold" style={{ color: c.accentInk, fontSize: 20 }}>+</T>
      </Pressable>
    );
  }
  const used = paid + booked + planned;
  const left = round(goal - used, cur);
  const seg = (v: number, color: string, key: string) => (v > 0 ? <View key={key} style={{ flex: v, backgroundColor: color }} /> : null);
  const usedBy = (k: string) => round(d.expenses.filter((e) => e.category === k).reduce((s2, e) => s2 + e.amount * e.rate, 0), cur);
  const rows = tripCats(split, d.expenses).map((k) => ({ k, plan: Number(split[k] ?? 0), used: usedBy(k) })).filter((r) => r.plan > 0 || r.used > 0);
  const hasSplit = Object.keys(split).length > 0;
  return (
    <Card style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T variant="bold" style={{ flex: 1 }}>🎯 {t('money.budgetOf', { amount: money(goal) })}</T>
        <IconBtn glyph="✎" label={t('money.edit')} onPress={startEdit} />
      </View>
      <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: c.soft }}>
        {seg(paid, c.hero, 'p')}{seg(booked, '#e0b94a', 'b')}{seg(planned, '#bccbd6', 'pl')}{seg(Math.max(0, left), 'transparent', 'l')}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <T variant="label">● {t('money.status.paid')} {money(paid)}</T>
        <T variant="label" style={{ color: '#a8841f' }}>● {t('money.status.booked')} {money(booked)}</T>
        <T variant="label" style={{ color: c.mute }}>● {t('money.status.planned')} {money(planned)}</T>
      </View>
      <T variant="small" style={{ color: left < 0 ? c.danger : c.sage }}>
        {left >= 0 ? t('money.budgetLeft', { amount: money(left) }) : t('money.budgetOver', { amount: money(-left) })}
      </T>
      {hasSplit ? (
        <View style={{ gap: 10, marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.line }}>
          <T variant="label" style={{ color: c.mute }}>{t('money.budgetByCat')}</T>
          {rows.map((r) => {
            const over = r.plan > 0 && r.used > r.plan;
            const pct = r.plan > 0 ? Math.min(1, r.used / r.plan) : 0;
            return (
              <View key={r.k} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T style={{ fontSize: 16, width: 24 }}>{catIcon(r.k)}</T>
                  <T variant="bold" style={{ flex: 1, minWidth: 0, fontSize: 14 }} numberOfLines={1}>{catName(r.k)}</T>
                  <T variant="small" style={{ color: over ? c.danger : c.mute }}>
                    {r.plan > 0 ? t('money.budgetCatUsed', { used: money(r.used), plan: money(r.plan) }) : t('money.budgetNoPlan', { used: money(r.used) })}
                  </T>
                </View>
                {r.plan > 0 && (
                  <View style={{ marginLeft: 32, gap: 2 }}>
                    <View style={{ height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: c.soft }}>
                      <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: over ? c.danger : c.sage }} />
                    </View>
                    <T variant="label" style={{ color: over ? c.danger : c.mute, fontSize: 11 }}>
                      {over ? t('money.budgetCatOver', { amount: money(round(r.used - r.plan, cur)) }) : t('money.budgetCatLeft', { amount: money(round(r.plan - r.used, cur)) })}
                    </T>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ) : (
        <Pressable onPress={startEdit} accessibilityRole="button" style={{ paddingVertical: 4 }}>
          <T variant="label" style={{ color: c.hero, textDecorationLine: 'underline' }}>{t('money.budgetSplit')}</T>
        </Pressable>
      )}
    </Card>
  );
}

/** People on the trip who haven't joined yet, so they can still be in splits and bookings. */
export function Travelers({ d, api }: { d: TripData; api: Api }) {
  const { t } = useTranslation();
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const missing = (d.trip.party_size ?? 1) > d.members.length + d.guests.length;
  if (!open && !d.guests.length) {
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={{ padding: 4 }}>
        <T variant="small" style={{ color: missing ? c.ink : c.mute }}>👤 {missing ? t('money.guestNudge') : t('money.guestAdd')}</T>
      </Pressable>
    );
  }
  const add = () => { if (!name.trim()) return; api.addGuest(name); setName(''); };
  return (
    <Card style={{ gap: 8 }}>
      <T variant="bold">👤 {t('money.guestTitle')}</T>
      <T variant="small" style={{ color: c.mute }}>{t('money.guestHelp')}</T>
      {d.guests.map((g) => (
        <View key={g.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Avatar id={g.id} name={g.name} size={26} />
          <T style={{ flex: 1 }}>{g.name} <T variant="small" style={{ color: c.mute }}>· {t('money.notJoined')}</T></T>
          <IconBtn glyph="✕" label={t('money.removeTraveler', { name: g.name })} onPress={() => (guestInUse(d, g.id) ? setMsg(t('money.guestInUse', { name: g.name })) : api.removeGuest(g.id))} />
        </View>
      ))}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Field value={name} onChangeText={(v) => { setName(v); setMsg(null); }} placeholder={t('money.guestPh')} accessibilityLabel={t('money.guestPh')} maxLength={60}
          onSubmitEditing={add} style={{ flex: 1, minWidth: 0 }} />
        <Btn small title={t('money.guestAddBtn')} onPress={add} />
      </View>
      {msg && <T variant="small" style={{ color: c.danger }}>{msg}</T>}
    </Card>
  );
}
