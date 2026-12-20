import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { askTrip, getAllowance, type AiAnswer, type AiSuggestion, type Progress } from '@/lib/brainstorm';

import { AiProgress } from './ai-progress';
import { flagFor } from '@/lib/flags';
import { partySize } from '@/lib/party';
import type { TripData, useTrip } from '@/lib/trip-data';
import { useColors } from '@/lib/theme';

import { FindBookings } from './find-bookings';
import { PremiumLink, TripPassButton } from './premium';
import { Btn, Card, Field, T } from './ui';
import { TabGlyph } from './tab-icons';

type Api = ReturnType<typeof useTrip>;
type Where = 'route' | 'days' | 'ideas' | 'money' | 'bookings';
/** On the Bookings tab, suggestions go to the packing list or the to-do list. */
type Target = 'pack' | 'todo';

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** A small "Ask AI" box that knows the whole trip. Suggestions can be added to the trip in one tap. */
export function AskAI({ d, api, where }: { d: TripData; api: Api; where: Where }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState<Progress | null>(null);
  const [res, setRes] = useState<AiAnswer | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<number>>(new Set());
  const [ordered, setOrdered] = useState(false);
  const [paste, setPaste] = useState(false);
  const [cap, setCap] = useState('');
  // Budget help (Money tab) is Premium only.
  const [premium, setPremium] = useState<boolean | null>(where === 'money' ? null : true);
  useEffect(() => { if (premium === null) getAllowance(d.trip.id).then((a) => setPremium(!!a && a.plan !== 'free')); }, [premium, d.trip.id]);

  // Bookings: the AI helps with packing, to-dos, and finding flights and stays.
  const book = where === 'bookings';
  const group = partySize(d) > 1;
  const [target, setTarget] = useState<Target | null>(null);
  const [put, setPut] = useState<Set<string>>(new Set());
  const [finding, setFinding] = useState(false);

  const prompts: string[] = book ? [] : (t(`ai.prompts.${where}`, { returnObjects: true }) as string[]);
  const legByName = (name: string) => d.legs.find((l) => norm(l.name) === norm(name)) ?? null;

  const ask = async (question: string, caption?: string, shown?: string, tgt: Target | null = null) => {
    if (!question.trim() || busy) return;
    if (!caption) setQ(shown ?? question); setTarget(tgt); setPut(new Set()); setBusy(true); setErr(null); setRes(null); setAdded(new Set()); setOrdered(false); setProg(null);
    try {
      setRes(await askTrip(d.trip.id, question.trim(), book ? 'route' : where, i18n.language, setProg, caption));
    } catch (e) {
      const m = (e as Error).message;
      if (m === 'premium_only') setPremium(false);
      setErr(m);
    } finally {
      setBusy(false);
    }
  };

  const add = async (s: AiSuggestion, i: number) => {
    if (s.kind === 'stop') {
      const code = /^[a-z]{2}$/i.test(s.country_code) ? s.country_code.toLowerCase() : null;
      const hasCoords = Number.isFinite(s.lat) && Number.isFinite(s.lon) && !(s.lat === 0 && s.lon === 0);
      await api.insertLeg(
        { name: s.title, country: s.country || null, country_code: code, lat: hasCoords ? s.lat : null, lon: hasCoords ? s.lon : null },
        s.after_stop ? legByName(s.after_stop)?.id ?? d.legs.at(-1)?.id ?? null : null,
        s.nights || 2,
      );
    } else {
      await api.addIdea({ title: s.title, leg_id: legByName(s.stop_name)?.id ?? null, note: s.note, link: '' });
    }
    setAdded((x) => new Set(x).add(i));
  };

  // Typed questions on Bookings carry a hint, so packing and to-do answers come back as things to add in one tap.
  const askTyped = () => ask(book ? `${q.trim()}\n\n${t('ai.book.hint')}` : q, undefined, q);
  const onList = (tgt: Target, title: string) => (tgt === 'pack' ? d.packing.some((x) => norm(x.label) === norm(title)) : d.todos.some((x) => norm(x.title) === norm(title)));
  const addTo = async (s: AiSuggestion, i: number, tgt: Target) => {
    setPut((x) => new Set(x).add(`${tgt}${i}`));
    if (tgt === 'pack') await api.addPacking(s.title, !group);
    else await api.addTodo({ title: s.title, due_date: null, personal: !group, assignee_id: null });
  };

  // A suggested new order for the stops: only when it names every stop exactly once and actually changes something.
  const newOrder = (() => {
    const names = res?.order ?? [];
    if (names.length !== d.legs.length || d.legs.length < 2) return null;
    // Match names to stops one by one, so a trip that visits the same city twice still works.
    const used = new Set<string>();
    const legs = names.map((n) => { const l = d.legs.find((x) => !used.has(x.id) && norm(x.name) === norm(n)); if (l) used.add(l.id); return l; });
    if (legs.some((l) => !l) || new Set(legs.map((l) => l!.id)).size !== d.legs.length) return null;
    return legs.every((l, i) => l!.id === d.legs[i].id) ? null : (legs as NonNullable<(typeof legs)[number]>[]);
  })();

  const errText = err && err !== 'premium_only' && (['limit', 'limit_free', 'setup', 'busy', 'refused'].includes(err) ? t(`brain.err.${err}`) : t('common.error'));

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button"
        style={({ pressed }) => ({ marginBottom: 14, borderRadius: 14, borderWidth: 1, borderColor: c.accent, backgroundColor: c.card, paddingVertical: 12, paddingHorizontal: 14, opacity: pressed ? 0.8 : 1 })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TabGlyph name="spark" color={c.ink} accent={c.accent} size={20} />
          <Text style={{ flex: 1, color: c.ink, fontFamily: fonts.bodyBold, fontSize: 15 }}>{t(`ai.open.${where}`)}</Text>
          {where === 'money' && premium === false && (
            <View style={{ backgroundColor: c.accent, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
              <T variant="label" style={{ color: c.accentInk, fontSize: 11 }}>{t('ai.premium')}</T>
            </View>
          )}
        </View>
      </Pressable>
    );
  }

  if (finding) return <View style={{ marginBottom: 14 }}><FindBookings d={d} api={api} startOpen onClose={() => setFinding(false)} /></View>;

  return (
    <Card style={{ gap: 10, marginBottom: 14, borderColor: c.accent }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}><TabGlyph name="spark" color={c.ink} accent={c.accent} size={20} /><T variant="bold">{t('ai.title')}</T></View>
        <Btn small kind="quiet" title="✕" label={t('ai.close')} onPress={() => setOpen(false)} />
      </View>
      {premium === false ? (
        <View style={{ gap: 8 }}>
          <T variant="small">{t('ai.moneyLock')}</T>
          <TripPassButton tripId={d.trip.id} />
          <PremiumLink />
        </View>
      ) : <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {prompts.map((p) => (
          <Pressable key={p} onPress={() => ask(p)} disabled={busy}
            style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: c.soft, opacity: pressed || busy ? 0.6 : 1 })}>
            <Text style={{ color: c.ink, fontFamily: fonts.bodyMed, fontSize: 13 }}>{p}</Text>
          </Pressable>
        ))}
      </View>
      {book && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {([['pack', '🎒'], ['todo', '✅']] as const).map(([k, icon]) => (
            <Pressable key={k} onPress={() => ask(t(`ai.book.${k}Q`), undefined, t(`ai.book.${k}`), k)} disabled={busy} accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: c.soft, opacity: busy ? 0.6 : 1 }}>
              <Text style={{ color: c.ink, fontFamily: fonts.bodyMed, fontSize: 13 }}>{icon} {t(`ai.book.${k}`)}</Text>
            </Pressable>
          ))}
          {d.legs.length > 0 && (
            <Pressable onPress={() => setFinding(true)} disabled={busy} accessibilityRole="button"
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 999, backgroundColor: c.soft, opacity: busy ? 0.6 : 1 }}>
              <Text style={{ color: c.ink, fontFamily: fonts.bodyMed, fontSize: 13 }}>✈️ {t('ai.book.find')}</Text>
            </Pressable>
          )}
        </View>
      )}
      {where === 'ideas' && (
        <View style={{ gap: 8, padding: 12, borderRadius: 12, backgroundColor: c.soft }}>
          <Pressable onPress={() => setPaste(!paste)} accessibilityRole="button" accessibilityState={{ expanded: paste }}>
            <T variant="bold">📋 {t('ai.pasteChip')} {paste ? '▾' : '▸'}</T>
            {!paste && <T variant="small" style={{ color: c.mute }}>{t('ai.pasteSub')}</T>}
          </Pressable>
          {paste && (
            <>
              <Field multiline numberOfLines={4} value={cap} onChangeText={setCap} placeholder={t('ai.pastePh')} accessibilityLabel={t('ai.pasteChip')}
                maxLength={3000} style={{ minHeight: 96, textAlignVertical: 'top', backgroundColor: c.card }} />
              <Btn small title={t('ai.pasteGo')} disabled={busy || cap.trim().length < 10} onPress={() => ask(t('ai.pasteQ'), cap.trim())} style={{ alignSelf: 'flex-start' }} />
            </>
          )}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Field style={{ flex: 1 }} placeholder={t('ai.placeholder')} accessibilityLabel={t('ai.title')} value={q} onChangeText={setQ} onSubmitEditing={askTyped} />
        <Btn title={t('ai.ask')} onPress={askTyped} disabled={busy || !q.trim()} />
      </View>
      {busy && <AiProgress p={prog} fallback={t('ai.thinking')} />}
      {errText && <T variant="small" style={{ color: c.danger }}>{errText}</T>}
      {res && (
        <View style={{ gap: 10 }}>
          <T>{res.answer}</T>
          {newOrder && (
            <View style={{ gap: 8, padding: 12, borderRadius: 12, backgroundColor: c.soft }}>
              <T variant="label" style={{ color: c.mute }}>{t('ai.order')}</T>
              <T variant="bold">{newOrder.map((l) => l.name).join(' → ')}</T>
              <Btn small kind={ordered ? 'ghost' : 'primary'} title={ordered ? `✓ ${t('ai.ordered')}` : t('ai.useOrder')} disabled={ordered} style={{ alignSelf: 'flex-start' }}
                onPress={async () => { await api.setLegOrder(newOrder.map((l) => l.id)); setOrdered(true); }} />
            </View>
          )}
          {book && res.suggestions.map((s, i) => s.kind !== 'idea' ? null : (
            <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 10, borderRadius: 12, backgroundColor: c.soft }}>
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="bold">{s.title}</T>
                {!!s.note && <T variant="small" style={{ color: c.mute }}>{s.note}</T>}
              </View>
              <View style={{ gap: 6 }}>
                {(target ? [target] : (['pack', 'todo'] as const)).map((k) => {
                  const done = put.has(`${k}${i}`) || onList(k, s.title);
                  return <Btn key={k} small kind={done ? 'ghost' : 'primary'} disabled={done} onPress={() => addTo(s, i, k)}
                    title={done ? `✓ ${t('ai.added')}` : `+ ${t(k === 'pack' ? 'ai.book.addPack' : 'ai.book.addTodo')}`} />;
                })}
              </View>
            </View>
          ))}
          {!book && res.suggestions.map((s, i) => {
            const done = added.has(i);
            return (
              <View key={i} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', padding: 10, borderRadius: 12, backgroundColor: c.soft }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="bold">
                    {s.kind === 'stop' ? `📍 ${s.title} ${flagFor(s.country_code)}` : `💡 ${s.title}`}
                    {s.kind === 'stop' && s.nights ? <Text style={{ color: c.mute, fontFamily: fonts.body }}>  ·  {t('trips.nights', { count: s.nights })}</Text> : null}
                  </T>
                  <T variant="small" style={{ color: c.mute }}>
                    {s.note}
                    {s.kind === 'stop' && s.after_stop ? ` ${t('ai.after', { stop: s.after_stop })}` : ''}
                    {s.kind === 'idea' && s.stop_name ? ` (${s.stop_name})` : ''}
                  </T>
                </View>
                <Btn small kind={done ? 'ghost' : 'primary'} title={done ? `✓ ${t('ai.added')}` : s.kind === 'stop' ? t('ai.addStop') : t('ai.pinIdea')}
                  onPress={() => add(s, i)} disabled={done} />
              </View>
            );
          })}
          <T variant="small" style={{ color: c.mute }}>{t('brain.disclaimer')}</T>
        </View>
      )}
      </>}
    </Card>
  );
}
