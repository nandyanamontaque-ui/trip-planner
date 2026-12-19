import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { askTrip, type AiAnswer, type AiSuggestion } from '@/lib/brainstorm';
import { flagFor } from '@/lib/flags';
import type { TripData, useTrip } from '@/lib/trip-data';
import { useColors } from '@/lib/theme';

import { Btn, Card, Field, T } from './ui';

type Api = ReturnType<typeof useTrip>;
type Where = 'route' | 'days' | 'ideas';

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** A small "Ask AI" box that knows the whole trip. Suggestions can be added to the trip in one tap. */
export function AskAI({ d, api, where }: { d: TripData; api: Api; where: Where }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<AiAnswer | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<number>>(new Set());

  const prompts: string[] = t(`ai.prompts.${where}`, { returnObjects: true }) as string[];
  const legByName = (name: string) => d.legs.find((l) => norm(l.name) === norm(name)) ?? null;

  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    setQ(question); setBusy(true); setErr(null); setRes(null); setAdded(new Set());
    try {
      setRes(await askTrip(d.trip.id, question.trim(), where, i18n.language));
    } catch (e) {
      setErr((e as Error).message);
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

  const errText = err && (['limit', 'limit_free', 'setup', 'busy', 'refused'].includes(err) ? t(`brain.err.${err}`) : t('common.error'));

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button"
        style={({ pressed }) => ({ marginBottom: 14, borderRadius: 14, borderWidth: 1, borderColor: c.accent, backgroundColor: c.card, paddingVertical: 12, paddingHorizontal: 14, opacity: pressed ? 0.8 : 1 })}>
        <Text style={{ color: c.ink, fontFamily: fonts.bodyBold, fontSize: 15 }}>✨ {t(`ai.open.${where}`)}</Text>
      </Pressable>
    );
  }

  return (
    <Card style={{ gap: 10, marginBottom: 14, borderColor: c.accent }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <T variant="bold" style={{ flex: 1 }}>✨ {t('ai.title')}</T>
        <Btn small kind="quiet" title="✕" label={t('ai.close')} onPress={() => setOpen(false)} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {prompts.map((p) => (
          <Pressable key={p} onPress={() => ask(p)} disabled={busy}
            style={({ pressed }) => ({ paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: c.soft, opacity: pressed || busy ? 0.6 : 1 })}>
            <Text style={{ color: c.ink, fontFamily: fonts.bodyMed, fontSize: 13 }}>{p}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Field style={{ flex: 1 }} placeholder={t('ai.placeholder')} accessibilityLabel={t('ai.title')} value={q} onChangeText={setQ} onSubmitEditing={() => ask(q)} />
        <Btn title={t('ai.ask')} onPress={() => ask(q)} disabled={busy || !q.trim()} />
      </View>
      {busy && (
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <ActivityIndicator color={c.mute} />
          <T variant="small" style={{ color: c.mute }}>{t('ai.thinking')}</T>
        </View>
      )}
      {errText && <T variant="small" style={{ color: c.danger }}>{errText}</T>}
      {res && (
        <View style={{ gap: 10 }}>
          <T>{res.answer}</T>
          {res.suggestions.map((s, i) => {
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
    </Card>
  );
}
