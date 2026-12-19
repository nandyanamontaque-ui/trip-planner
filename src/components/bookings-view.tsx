import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, Pressable, Share, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { INBOX_DOMAIN } from '@/lib/config';
import { fmtDate, legRanges, nightsBetween, parseDay, toDay, addDays } from '@/lib/dates';
import { legColor, tint } from '@/lib/stop-colors';
import { useColors } from '@/lib/theme';
import type { TripData, useTrip } from '@/lib/trip-data';
import { BOOKING_KINDS, type Booking, type BookingInput, type BookingKind } from '@/lib/types';

import { Avatar } from './avatar';
import { DateField } from './date-field';
import { FindBookings } from './find-bookings';
import { memberName } from './ideas-view';
import { legLabels, tripPeople } from '@/lib/people';
import { CURRENCIES, fmtMoney } from '@/lib/money';
import { TimeField } from './time-field';
import { Btn, Card, Field, IconBtn, T } from './ui';
import { PackingList } from './packing-list';
import { TodoList } from './todo-list';
import { DocsWarning } from './travel-docs';

type Api = ReturnType<typeof useTrip>;

export const KIND_ICON: Record<BookingKind, string> = { flight: '✈️', stay: '🛏️', transport: '🚆', activity: '🎟️', other: '📌' };

export function fmtTime(hhmm: string | null, lang: string) {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return new Intl.DateTimeFormat(lang === 'es' ? 'es' : 'en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h, m));
}

/** Which stop a date falls in, by the route's dates. */
/** "Avianca AV 31" -> "AV31": the airline code and flight number, if the title has one. */
export function flightCode(title: string): string | null {
  const m = title.toUpperCase().match(/\b([A-Z][A-Z0-9]|[A-Z0-9][A-Z])\s?(\d{1,4})\b/);
  return m ? `${m[1]}${m[2]}` : null;
}
const addDaysStr = (n: number) => { const x = new Date(); x.setDate(x.getDate() + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

export function legForDate(d: TripData, day: string | null): string | null {
  if (!day) return null;
  const r = legRanges(d.trip.start_date, d.legs.map((l) => l.nights));
  const k = nightsBetween(d.trip.start_date, day);
  const i = d.legs.findIndex((l, j) => k >= r[j].firstDay && k < r[j].firstDay + l.nights);
  return i >= 0 ? d.legs[i].id : null;
}

const blank = (me: string): BookingInput => ({
  kind: 'flight', title: '', leg_id: null, start_date: null, start_time: null, end_date: null, end_time: null,
  from_place: null, to_place: null, address: null, confirmation: null, link: null, notes: null, travelers: me ? [me] : [], status: 'confirmed',
});

export function BookingsView({ d, api }: { d: TripData; api: Api }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [editing, setEditing] = useState<{ id?: string; b: BookingInput } | null>(null);

  // Which stops still have nowhere to sleep (a stay covering at least one of their nights).
  const r = legRanges(d.trip.start_date, d.legs.map((l) => l.nights));
  const start = parseDay(d.trip.start_date);
  const covers = (b: (typeof d.bookings)[number], l: (typeof d.legs)[number], i: number) => {
    if (b.kind !== 'stay') return false;
    if (b.leg_id === l.id) return true;
    if (!b.start_date) return false;
    const a = toDay(addDays(start, r[i].firstDay)), z = toDay(addDays(start, r[i].firstDay + l.nights));
    return b.start_date < z && (b.end_date ?? b.start_date) > a;
  };
  // Only booked stays count as covered; a planned one is called out as still needing booking.
  const noStay = d.legs.filter((l, i) => l.nights > 0 && !d.bookings.some((b) => b.status !== 'planned' && covers(b, l, i)));
  const plannedOnly = noStay.filter((l) => d.bookings.some((b) => b.status === 'planned' && covers(b, l, d.legs.indexOf(l))));
  const nothing = noStay.filter((l) => !plannedOnly.includes(l));

  const dated = d.bookings.filter((b) => b.start_date);
  const undated = d.bookings.filter((b) => !b.start_date);
  const days = [...new Set(dated.map((b) => b.start_date!))].sort();
  const long = { weekday: 'long', month: 'short', day: 'numeric' } as const;
  const toCheck = d.bookings.filter((b) => b.status === 'pending').length;

  return (
    <View style={{ gap: 12 }}>
      <T variant="small" style={{ color: c.mute }}>{t('bookings.help')}</T>
      <DocsWarning d={d} />
      <TodoList d={d} api={api} />
      <PackingList d={d} api={api} />
      {toCheck > 0 && (
        <View style={{ backgroundColor: tint(c.accent, '22'), borderLeftWidth: 4, borderLeftColor: c.accent, borderRadius: 12, padding: 12 }}>
          <T variant="label">📬 {t('bookings.inbox.toCheck', { count: toCheck })}</T>
        </View>
      )}
      {d.legs.length > 0 && (
        <View style={{ backgroundColor: c.soft, borderLeftWidth: 4, borderLeftColor: noStay.length ? c.accent : c.sage, borderRadius: 12, padding: 12, gap: 4 }}>
          {!noStay.length && <T variant="label">✓ {t('bookings.staysOk')}</T>}
          {nothing.length > 0 && <T variant="label">🛏️ {t('bookings.staysMissing', { list: nothing.map((l) => l.name).join(', ') })}</T>}
          {plannedOnly.length > 0 && <T variant="label">🛏️ {t('bookings.staysPlanned', { list: plannedOnly.map((l) => l.name).join(', ') })}</T>}
        </View>
      )}

      <Inbox d={d} />

      <FindBookings d={d} api={api} />

      {editing && !editing.id
        ? <BookingForm d={d} init={editing.b} onCancel={() => setEditing(null)} onSave={(b, m) => { api.saveBooking(b, undefined, m); setEditing(null); }} />
        : <Btn title={`+ ${t('bookings.add')}`} onPress={() => setEditing({ b: blank(d.me) })} style={{ alignSelf: 'flex-start' }} />}

      {d.bookings.length === 0 && !editing && <Card style={{ borderStyle: 'dashed' }}><T style={{ color: c.mute }}>{t('bookings.empty')}</T></Card>}

      {days.map((day) => (
        <View key={day} style={{ gap: 8 }}>
          <T variant="label" style={{ color: c.mute, marginTop: 6 }}>{fmtDate(parseDay(day), i18n.language, long)}</T>
          {dated.filter((b) => b.start_date === day).map((b) => editing?.id === b.id
            ? <BookingForm key={b.id} d={d} bookingId={b.id} init={editing.b} onCancel={() => setEditing(null)} onSave={(x, m) => { api.saveBooking(x, b.id, m); setEditing(null); }} />
            : <BookingCard key={b.id} b={b} d={d} onEdit={() => setEditing({ id: b.id, b: toInput(b) })} onRemove={() => api.removeBooking(b.id)} onConfirm={() => api.confirmBooking(b.id)} />)}
        </View>
      ))}
      {undated.length > 0 && (
        <View style={{ gap: 8 }}>
          <T variant="label" style={{ color: c.mute, marginTop: 6 }}>{t('bookings.noDate')}</T>
          {undated.map((b) => editing?.id === b.id
            ? <BookingForm key={b.id} d={d} bookingId={b.id} init={editing.b} onCancel={() => setEditing(null)} onSave={(x, m) => { api.saveBooking(x, b.id, m); setEditing(null); }} />
            : <BookingCard key={b.id} b={b} d={d} onEdit={() => setEditing({ id: b.id, b: toInput(b) })} onRemove={() => api.removeBooking(b.id)} onConfirm={() => api.confirmBooking(b.id)} />)}
        </View>
      )}
    </View>
  );
}

function toInput(b: Booking): BookingInput {
  const { id: _i, trip_id: _t, source: _s, created_by: _c, created_at: _a, status, ...rest } = b;
  return { ...rest, status: status === 'planned' ? 'planned' : 'confirmed' };
}

function BookingCard({ b, d, onEdit, onRemove, onConfirm }: { b: Booking; d: TripData; onEdit: () => void; onRemove: () => void; onConfirm: () => void }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [arm, setArm] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (!arm) return; const x = setTimeout(() => setArm(false), 4000); return () => clearTimeout(x); }, [arm]);
  const leg = d.legs.find((l) => l.id === b.leg_id);
  const pending = b.status === 'pending';
  const when = (day: string | null, time: string | null) =>
    [day ? fmtDate(parseDay(day), i18n.language, { weekday: 'short', month: 'short', day: 'numeric' }) : '', fmtTime(time, i18n.language)].filter(Boolean).join(', ');
  const all = tripPeople(d);
  const everyone = all.length > 1 && all.every((m) => b.travelers.includes(m.id));
  const planned = b.status === 'planned';
  const out = b.return_of ? d.bookings.find((x) => x.id === b.return_of) : undefined;
  const back = d.bookings.find((x) => x.return_of === b.id);
  const priceOf = (x: typeof b) => (x.price != null ? fmtMoney(Number(x.price), x.price_currency || d.trip.currency || 'USD', i18n.language) : null);
  const price = out ? (priceOf(out) ? t('bookings.rtWith', { title: out.title, price: priceOf(out) }) : null)
    : back && priceOf(b) ? t('bookings.rtTotal', { price: priceOf(b) }) : priceOf(b);
  const payLine = [price, b.paid === 'paid' ? `✓ ${t('bookings.paidYes')}` : b.paid === 'unpaid' ? t('bookings.paidNo') : null,
    b.paid === 'unpaid' && b.pay_by ? t('bookings.payBy', { date: fmtDate(parseDay(b.pay_by), i18n.language, { month: 'short', day: 'numeric' }) }) : null].filter(Boolean).join(' · ');

  const copy = async () => {
    if (!b.confirmation) return;
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) await navigator.clipboard.writeText(b.confirmation);
    else await Share.share({ message: b.confirmation });
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  let line = '';
  if (b.kind === 'stay') {
    const n = b.start_date && b.end_date ? nightsBetween(b.start_date, b.end_date) : 0;
    line = [b.start_date && t('bookings.checkIn', { t: when(b.start_date, b.start_time) }), b.end_date && t('bookings.checkOut', { t: when(b.end_date, b.end_time) }), n > 0 && t('bookings.nights', { count: n })].filter(Boolean).join(' · ');
  } else {
    const a = fmtTime(b.start_time, i18n.language), z = b.end_date && b.end_date !== b.start_date ? when(b.end_date, b.end_time) : fmtTime(b.end_time, i18n.language);
    line = [a && z ? `${a} → ${z}` : a || z].filter(Boolean).join('');
  }
  const route = b.from_place || b.to_place ? `${b.from_place ?? '?'} → ${b.to_place ?? '?'}` : '';

  return (
    <Card style={{ gap: 6, borderLeftWidth: 6, borderLeftColor: legColor(d.legs, b.leg_id) ?? c.line, ...(pending ? { borderColor: c.accent, borderStyle: 'dashed' as const } : planned ? { borderStyle: 'dashed' as const } : null) }}>
      {planned && (
        <View style={{ alignSelf: 'flex-start', backgroundColor: c.soft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
          <T variant="label">🗓️ {t('bookings.notBooked')}</T>
        </View>
      )}
      {pending && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <View style={{ backgroundColor: tint(c.accent, '26'), borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
            <T variant="label">📬 {t('bookings.inbox.pending')}</T>
          </View>
          <View style={{ flex: 1 }} />
          <Btn small title={`✓ ${t('bookings.inbox.confirm')}`} onPress={onConfirm} />
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: tint(legColor(d.legs, b.leg_id) ?? '#888888', '26'), alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontSize: 20, lineHeight: 26 }}>{KIND_ICON[b.kind]}</T>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="bold">{b.title}</T>
          <T variant="small" style={{ color: c.mute }}>{[t(`bookings.kinds.${b.kind}`), leg?.name].filter(Boolean).join(' · ')}</T>
        </View>
        <IconBtn glyph="✎" label={t('bookings.edit')} onPress={onEdit} />
        <IconBtn glyph={arm ? '!' : '✕'} label={arm ? t('bookings.removeSure') : t('bookings.remove')} onPress={() => (arm ? onRemove() : setArm(true))} />
      </View>
      {!!route && <T style={{ fontFamily: fonts.bodyBold }}>{route}</T>}
      {!!line && <T variant="small">{line}</T>}
      {!!b.address && <T variant="small" style={{ color: c.mute }}>{b.address}</T>}
      {!!payLine && <T variant="small" style={{ fontFamily: fonts.bodyBold, color: b.paid === 'unpaid' ? '#a8841f' : c.ink }}>💳 {payLine}</T>}
      {!!b.notes && <T variant="small" style={{ color: c.mute }}>{b.notes}</T>}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
        {everyone
          ? <T variant="label" style={{ color: c.mute }}>{t('bookings.everyone')}</T>
          : b.travelers.map((u) => (
            <View key={u} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Avatar id={u} name={memberName(d, u)} size={22} />
              <T variant="label" style={{ color: c.mute }}>{memberName(d, u)}</T>
            </View>
          ))}
        <View style={{ flex: 1 }} />
        {!!b.confirmation && (
          <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={t('bookings.copy')}
            style={{ backgroundColor: c.soft, borderRadius: 8, paddingHorizontal: 10, minHeight: 32, justifyContent: 'center' }}>
            <T variant="label" style={{ fontFamily: fonts.bodyBold, letterSpacing: 1 }}>{copied ? t('bookings.copied') : b.confirmation}</T>
          </Pressable>
        )}
        {b.kind === 'flight' && flightCode(b.title) && b.start_date && b.start_date >= addDaysStr(-1) && b.start_date <= addDaysStr(3) && (
          <Btn small kind="ghost" title={`🛫 ${t('bookings.liveStatus')}`} onPress={() => Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(`${flightCode(b.title)} flight status`)}`)} />
        )}
        {!!b.link && <Btn small kind="ghost" title={t('bookings.open')} onPress={() => Linking.openURL(/^https?:\/\//i.test(b.link!) ? b.link! : `https://${b.link}`)} />}
      </View>
    </Card>
  );
}

function BookingForm({ d, init, bookingId, onSave, onCancel }: { d: TripData; init: BookingInput; bookingId?: string; onSave: (b: BookingInput, toMoney: boolean) => void; onCancel: () => void }) {
  const { t, i18n } = useTranslation();
  const people = tripPeople(d);
  const legNames = legLabels(d, i18n.language);
  const [priceTxt, setPriceTxt] = useState(init.price != null ? String(init.price) : '');
  const c = useColors();
  const [b, setB] = useState<BookingInput>(init);
  const [autoLeg, setAutoLeg] = useState(init.leg_id == null);
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<BookingInput>) => setB((x) => ({ ...x, ...p }));
  const txt = (v: string) => (v.trim() ? v : null);
  const moves = b.kind === 'flight' || b.kind === 'transport';
  const linked = bookingId ? d.expenses.find((e) => e.booking_id === bookingId) : undefined;
  const [toMoney, setToMoney] = useState(!bookingId || !!linked);
  // Other trips of the same kind this one could be the return of.
  const outbounds = d.bookings.filter((x) => x.id !== bookingId && x.kind === b.kind && !x.return_of && (moves));
  const outbound = b.return_of ? d.bookings.find((x) => x.id === b.return_of) : undefined;

  const save = () => {
    if (!b.title.trim()) { setErr(t('bookings.needTitle')); return; }
    let end_date = b.end_date;
    if (end_date && b.start_date && end_date < b.start_date) end_date = b.start_date;
    // Flights and trains count toward the stop you arrive in.
    const leg_id = autoLeg ? legForDate(d, (moves ? end_date : null) ?? b.start_date) : b.leg_id;
    const n = Number(priceTxt.replace(/[^0-9.,]/g, '').replace(/,(?=\d{3}\b)/g, '').replace(',', '.'));
    const price = priceTxt.trim() && n >= 0 ? n : null;
    const rt = !!b.return_of;
    onSave({ ...b, end_date, leg_id, price: rt ? null : price, price_currency: !rt && price != null ? b.price_currency || d.trip.currency || 'USD' : null, paid: rt ? null : price != null || b.paid ? b.paid ?? null : null }, toMoney);
  };

  const pill = (on: boolean, label: string, onPress: () => void, key: string) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ borderWidth: 1, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.hero : c.card, borderRadius: 20, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' }}>
      <T variant="label" style={{ color: on ? c.heroInk : c.ink }}>{label}</T>
    </Pressable>
  );
  const label = (s: string) => <T variant="label" style={{ color: c.mute, marginTop: 4 }}>{s}</T>;

  return (
    <Card style={{ gap: 8, borderColor: c.hero }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {pill(b.status !== 'planned', `✓ ${t('bookings.booked')}`, () => set({ status: 'confirmed' }), 'bk')}
        {pill(b.status === 'planned', `🗓️ ${t('bookings.notBooked')}`, () => set({ status: 'planned' }), 'nb')}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {BOOKING_KINDS.map((k) => pill(b.kind === k, `${KIND_ICON[k]} ${t(`bookings.kinds.${k}`)}`, () => set({ kind: k }), k))}
      </View>
      <Field value={b.title} onChangeText={(v) => { set({ title: v }); setErr(null); }} placeholder={t(`bookings.titlePh.${b.kind}`)} accessibilityLabel={t(`bookings.titlePh.${b.kind}`)} />
      {moves && (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Field value={b.from_place ?? ''} onChangeText={(v) => set({ from_place: txt(v) })} placeholder={t('bookings.fromPh')} accessibilityLabel={t('bookings.from')} style={{ flex: 1, minWidth: 0 }} />
          <Field value={b.to_place ?? ''} onChangeText={(v) => set({ to_place: txt(v) })} placeholder={t('bookings.toPh')} accessibilityLabel={t('bookings.to')} style={{ flex: 1, minWidth: 0 }} />
        </View>
      )}
      {(b.kind === 'stay' || b.kind === 'activity' || b.kind === 'other') && (
        <Field value={b.address ?? ''} onChangeText={(v) => set({ address: txt(v) })} placeholder={t('bookings.addressPh')} accessibilityLabel={t('bookings.address')} />
      )}

      {label(t(`bookings.start.${b.kind}`))}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <DateField value={b.start_date ?? ''} label={`${t(`bookings.start.${b.kind}`)} ${t('bookings.date')}`} onChange={(v) => set({ start_date: v || null })} />
        <TimeField value={b.start_time ?? ''} label={`${t(`bookings.start.${b.kind}`)} ${t('bookings.time')}`} onChange={(v) => set({ start_time: /^\d{2}:\d{2}$/.test(v) ? v : null })} />
      </View>
      {label(t(`bookings.end.${b.kind}`))}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <DateField value={b.end_date ?? ''} label={`${t(`bookings.end.${b.kind}`)} ${t('bookings.date')}`} onChange={(v) => set({ end_date: v || null })} />
        <TimeField value={b.end_time ?? ''} label={`${t(`bookings.end.${b.kind}`)} ${t('bookings.time')}`} onChange={(v) => set({ end_time: /^\d{2}:\d{2}$/.test(v) ? v : null })} />
      </View>

      {d.legs.length > 0 && <>
        {label(t('bookings.stop'))}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {pill(autoLeg, t('bookings.autoStop'), () => setAutoLeg(true), 'auto')}
          {d.legs.map((l) => pill(!autoLeg && b.leg_id === l.id, legNames[l.id], () => { setAutoLeg(false); set({ leg_id: l.id }); }, l.id))}
        </View>
      </>}

      {people.length > 1 && <>
        {label(t('bookings.who'))}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {pill(people.every((m) => b.travelers.includes(m.id)), t('bookings.everyone'), () => set({ travelers: people.map((m) => m.id) }), 'all')}
          {people.map((m) => pill(b.travelers.includes(m.id), m.id === d.me ? t('money.you') : m.name,
            () => {
              // From "Everyone", tapping a person means just them. Otherwise tap to add or remove (always keep one).
              const all = people.length > 1 && people.every((p) => b.travelers.includes(p.id));
              if (all) return set({ travelers: [m.id] });
              const next = b.travelers.includes(m.id) ? b.travelers.filter((x) => x !== m.id) : [...b.travelers, m.id];
              if (next.length) set({ travelers: next });
            }, m.id))}
        </View>
      </>}

      {moves && outbounds.length > 0 && <>
        {label(t('bookings.returnOf'))}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {pill(!b.return_of, t('bookings.oneWay'), () => set({ return_of: null }), 'ow')}
          {outbounds.slice(0, 6).map((x) => pill(b.return_of === x.id, `↩ ${x.title}`, () => set({ return_of: x.id }), `rt-${x.id}`))}
        </View>
      </>}
      {outbound ? (
        <T variant="small" style={{ color: c.mute }}>{t('bookings.rtPriceOn', { title: outbound.title })}</T>
      ) : <>
      {label(t('bookings.price'))}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <Field value={priceTxt} onChangeText={setPriceTxt} placeholder="0.00" keyboardType="decimal-pad" accessibilityLabel={t('bookings.price')} style={{ width: 130 }} />
        {[...new Set([d.trip.currency || 'USD', b.price_currency || d.trip.currency || 'USD', ...CURRENCIES.slice(0, 4)])].map((k) =>
          pill((b.price_currency || d.trip.currency || 'USD') === k, k, () => set({ price_currency: k }), `cur-${k}`))}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {pill(b.paid === 'paid', `✓ ${t('bookings.paidYes')}`, () => set({ paid: b.paid === 'paid' ? null : 'paid' }), 'pd')}
        {pill(b.paid === 'unpaid', t('bookings.paidNo'), () => set({ paid: b.paid === 'unpaid' ? null : 'unpaid' }), 'up')}
        {b.paid === 'unpaid' && <DateField value={b.pay_by ?? ''} label={t('bookings.payByLabel')} onChange={(v) => set({ pay_by: v || null })} />}
      </View>
      {priceTxt.trim() !== '' && (linked ? (
        <T variant="small" style={{ color: c.sage }}>✓ {t('bookings.linkedMoney')}</T>
      ) : (
        <Pressable onPress={() => setToMoney(!toMoney)} accessibilityRole="checkbox" accessibilityState={{ checked: toMoney }} aria-checked={toMoney}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 }}>
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: toMoney ? c.hero : c.line, backgroundColor: toMoney ? c.hero : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {toMoney && <T variant="label" style={{ color: c.heroInk, fontSize: 12 }}>✓</T>}
          </View>
          <T variant="small" style={{ flex: 1 }}>{t('bookings.alsoMoney')}</T>
        </Pressable>
      ))}
      </>}

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Field value={b.confirmation ?? ''} onChangeText={(v) => set({ confirmation: txt(v) })} placeholder={t('bookings.confPh')} accessibilityLabel={t('bookings.conf')} autoCapitalize="characters" style={{ flex: 1, minWidth: 140 }} />
        <Field value={b.link ?? ''} onChangeText={(v) => set({ link: txt(v) })} placeholder={t('bookings.link')} accessibilityLabel={t('bookings.link')} autoCapitalize="none" keyboardType="url" style={{ flex: 2, minWidth: 180 }} />
      </View>
      <Field value={b.notes ?? ''} onChangeText={(v) => set({ notes: txt(v) })} placeholder={t('bookings.notesPh')} accessibilityLabel={t('bookings.notes')} multiline />
      {err && <T variant="small" style={{ color: c.danger }}>{err}</T>}
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
        <Btn title={t('common.save')} onPress={save} />
        <Btn kind="ghost" title={t('common.cancel')} onPress={onCancel} />
      </View>
    </Card>
  );
}

/** The trip's own email address: forward a confirmation there and the booking shows up here. */
function Inbox({ d }: { d: TripData }) {
  const { t } = useTranslation();
  const c = useColors();
  const [copied, setCopied] = useState(false);
  const [now] = useState(() => Date.now());
  if (!d.trip.inbox_code) return null;
  const address = `${d.trip.inbox_code}@${INBOX_DOMAIN}`;
  const copy = async () => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) await navigator.clipboard.writeText(address);
    else await Share.share({ message: address });
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  // Only the latest email, and only for two days, so old news doesn't linger.
  const last = d.inbox[0];
  const fresh = last && now - new Date(last.created_at).getTime() < 2 * 86400000 ? last : null;
  const subj = fresh?.subject || t('bookings.inbox.noSubject');
  const note = fresh && (fresh.status === 'added' ? t('bookings.inbox.added', { count: fresh.added, s: subj }) : t(`bookings.inbox.${fresh.status}`, { s: subj }));
  return (
    <Card style={{ gap: 8 }}>
      <T variant="bold">📬 {t('bookings.inbox.title')}</T>
      <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel={t('bookings.inbox.copy')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.soft, borderRadius: 10, paddingHorizontal: 12, minHeight: 44 }}>
        <T variant="small" style={{ flex: 1, fontFamily: fonts.bodyBold, paddingVertical: 8 }}>{address}</T>
        <T variant="label" style={{ color: c.hero }}>{copied ? t('bookings.inbox.copied') : t('bookings.inbox.copy')}</T>
      </Pressable>
      <T variant="small" style={{ color: c.mute }}>{t('bookings.inbox.sub')}</T>
      {!!note && <T variant="small" style={{ color: fresh!.status === 'added' ? c.ink : c.danger }}>{note}</T>}
    </Card>
  );
}
