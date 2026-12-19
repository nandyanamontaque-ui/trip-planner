import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { addBucket, emojiFor, isCustomTag, loadBucket, removeBucket, sameDream, TAG_ICON, TAGS, updateBucket, type BucketItem } from '@/lib/bucket';
import { today } from '@/lib/dates';
import { flagFor } from '@/lib/flags';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';

import { Btn, Field, T } from './ui';

type TripLite = { id: string; name: string };

function Row({ it, mine, highlight, onToggle, onRemove, tripName }: {
  it: BucketItem; mine: boolean; highlight?: boolean; tripName?: string;
  onToggle?: () => void; onRemove?: () => void;
}) {
  const { t } = useTranslation();
  const c = useColors();
  const flag = flagFor(it.country_code);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: highlight ? c.soft : 'transparent', paddingHorizontal: highlight ? 8 : 0 }}>
      {mine ? (
        <Pressable onPress={onToggle} accessibilityRole="checkbox" accessibilityState={{ checked: it.done }} aria-checked={it.done} accessibilityLabel={it.title}
          style={{ width: 28, height: 28, borderRadius: 8, borderWidth: 2, borderColor: it.done ? c.hero : c.line, backgroundColor: it.done ? c.hero : c.card, alignItems: 'center', justifyContent: 'center' }}>
          {it.done && <T style={{ color: '#fff', fontSize: 15 }}>✓</T>}
        </Pressable>
      ) : (
        <T style={{ fontSize: 20, width: 28, textAlign: 'center' }}>{emojiFor(it)}</T>
      )}
      <View style={{ flex: 1, gap: 1 }}>
        <T variant="bold" style={it.done ? { textDecorationLine: 'line-through', color: c.mute } : undefined}>
          {mine ? `${emojiFor(it)} ` : ''}{it.title}
        </T>
        {(it.place || flag || (it.tags ?? []).length > 0 || it.private || (it.done && tripName)) && (
          <T variant="small" style={{ color: c.mute }}>
            {[it.place && `${flag ? `${flag} ` : ''}${it.place}`, !it.place && flag,
              ...(it.tags ?? []).map((g) => (isCustomTag(g) ? g.slice(2) : t(`bucket.tag.${g}`))), it.done && tripName && t('bucket.doneOn', { trip: tripName }), it.private && `🔒 ${t('bucket.justMe')}`].filter(Boolean).join('  ·  ')}
          </T>
        )}
      </View>
      {mine && onRemove && <Btn small kind="quiet" title="✕" label={t('common.delete')} onPress={onRemove} />}
    </View>
  );
}

/** Your own bucket list experiences: add, check off (and say which trip), make one "just for me". */
export function MyBucketList({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const [items, setItems] = useState<BucketItem[] | null>(null);
  const [trips, setTrips] = useState<TripLite[]>([]);
  const [title, setTitle] = useState('');
  const [place, setPlace] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const [priv, setPriv] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    loadBucket(userId).then(setItems);
    supabase.from('trips').select('id,name,start_date').lte('start_date', today()).order('start_date', { ascending: false }).limit(30)
      .then(({ data }) => setTrips(Array.isArray(data) ? (data as TripLite[]) : []));
  }, [userId]);

  const add = async (text = title) => {
    if (!text.trim()) return;
    setErr(null);
    const r = await addBucket({ title: text, place, tags, private: priv });
    if (r.error || !r.data) { setErr(t('common.error')); return; }
    setItems((xs) => [...(xs ?? []), r.data as BucketItem]);
    setTitle(''); setPlace(''); setTags([]); setCustom(''); setPriv(false);
  };
  const patch = async (id: string, p: Partial<BucketItem>) => {
    const before = items;
    setItems((xs) => (xs ?? []).map((x) => (x.id === id ? { ...x, ...p } : x)));
    const { error } = await updateBucket(id, p);
    if (error) { setItems(before); setErr(t('common.error')); }
  };
  const finish = (id: string, tripId: string | null) => { setAsking(null); patch(id, { done: true, done_at: today(), done_trip_id: tripId }); };
  const remove = async (id: string) => {
    const before = items;
    setItems((xs) => (xs ?? []).filter((x) => x.id !== id));
    const { error } = await removeBucket(id);
    if (error) setItems(before);
  };

  if (!items) return null;
  const open = items.filter((x) => !x.done);
  const done = items.filter((x) => x.done);
  const tripName = (id: string | null) => trips.find((x) => x.id === id)?.name;
  const ideas = ['skydive', 'lights', 'cooking', 'balloon', 'turtles', 'volcano'].map((k) => t(`bucket.idea.${k}`)).filter((x) => !items.some((i) => i.title === x));

  return (
    <View style={{ gap: 10 }}>
      {open.length === 0 && done.length === 0 && <T variant="small" style={{ color: c.mute }}>{t('bucket.none')}</T>}
      {open.map((it) => (
        <View key={it.id} style={{ gap: 6 }}>
          <Row it={it} mine onToggle={() => setAsking(asking === it.id ? null : it.id)} onRemove={() => remove(it.id)} />
          {asking === it.id && (
            <View style={{ gap: 6, padding: 10, borderRadius: 12, backgroundColor: c.soft }}>
              <T variant="bold">🎉 {t('bucket.whichTrip')}</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {trips.slice(0, 8).map((tr) => <Btn key={tr.id} small kind="ghost" title={tr.name} onPress={() => finish(it.id, tr.id)} />)}
                <Btn small kind="ghost" title={t('bucket.noTrip')} onPress={() => finish(it.id, null)} />
              </View>
            </View>
          )}
        </View>
      ))}
      {done.length > 0 && <T variant="label" style={{ color: c.mute, marginTop: 4 }}>{t('bucket.doneTitle', { count: done.length })}</T>}
      {done.map((it) => (
        <Row key={it.id} it={it} mine tripName={tripName(it.done_trip_id)} onToggle={() => patch(it.id, { done: false, done_at: null, done_trip_id: null })} onRemove={() => remove(it.id)} />
      ))}

      {!adding && items.length > 0 ? (
        <Btn kind="ghost" title={`+ ${t('bucket.add')}`} onPress={() => setAdding(true)} style={{ alignSelf: 'flex-start', marginTop: 4 }} />
      ) : (
      <View style={{ gap: 8, marginTop: 6, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: c.line }}>
        <T variant="label" style={{ color: c.mute }}>{t('bucket.add')}</T>
        <Field value={title} onChangeText={setTitle} onSubmitEditing={() => add()} placeholder={t('bucket.titlePh')} accessibilityLabel={t('bucket.add')} maxLength={120} />
        <Field value={place} onChangeText={setPlace} placeholder={t('bucket.wherePh')} accessibilityLabel={t('bucket.where')} maxLength={80} />
        <T variant="small" style={{ color: c.mute }}>{t('bucket.tagsHelp')}</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {[...TAGS, ...tags.filter(isCustomTag)].map((g) => {
            const on = tags.includes(g);
            return (
              <Pressable key={g} onPress={() => setTags(on ? tags.filter((x) => x !== g) : tags.length < 8 ? [...tags, g] : tags)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on}
                style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1.5, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.soft : c.card }}>
                <T variant="small">{isCustomTag(g) ? `🏷️ ${g.slice(2)}` : `${TAG_ICON[g]} ${t(`bucket.tag.${g}`)}`}</T>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Field value={custom} onChangeText={setCustom} placeholder={t('bucket.customPh')} accessibilityLabel={t('bucket.customPh')} maxLength={24} style={{ flex: 1, minWidth: 0 }}
            onSubmitEditing={() => { const v = custom.trim(); if (v && tags.length < 8 && !tags.includes(`c:${v}`)) setTags([...tags, `c:${v}`]); setCustom(''); }} />
          <Btn small kind="ghost" title={t('bucket.addTag')} disabled={!custom.trim() || tags.length >= 8}
            onPress={() => { const v = custom.trim(); if (!tags.includes(`c:${v}`)) setTags([...tags, `c:${v}`]); setCustom(''); }} />
        </View>
        <Pressable onPress={() => setPriv(!priv)} accessibilityRole="checkbox" accessibilityState={{ checked: priv }} aria-checked={priv} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 }}>
          <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: priv ? c.hero : c.line, backgroundColor: priv ? c.hero : c.card, alignItems: 'center', justifyContent: 'center' }}>
            {priv && <T style={{ color: '#fff', fontSize: 12 }}>✓</T>}
          </View>
          <T variant="small">🔒 {t('bucket.privateLabel')}</T>
        </Pressable>
        <Btn title={t('bucket.addBtn')} disabled={!title.trim()} onPress={() => add()} />
        {err && <T variant="small" style={{ color: c.danger }}>{err}</T>}
        {ideas.length > 0 && (
          <View style={{ gap: 6 }}>
            <T variant="small" style={{ color: c.mute }}>{t('bucket.needIdeas')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {ideas.map((x) => (
                <Pressable key={x} onPress={() => setTitle(x)} accessibilityRole="button"
                  style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: c.soft }}>
                  <T variant="small">+ {x}</T>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      </View>
      )}
    </View>
  );
}

/** Someone else's shared experiences, with the ones you both dream of called out. */
export function TheirBucketList({ items, mine }: { items: BucketItem[]; mine: BucketItem[] }) {
  const { t } = useTranslation();
  const open = items.filter((x) => !x.done);
  const done = items.filter((x) => x.done);
  const both = open.filter((x) => mine.some((m) => !m.done && sameDream(m.title, x.title)));
  if (!items.length) return null;
  return (
    <View style={{ gap: 6 }}>
      {both.length > 0 && <T variant="bold">✨ {t('bucket.bothDream', { count: both.length })}</T>}
      {open.map((it) => <Row key={it.id} it={it} mine={false} highlight={both.includes(it)} />)}
      {done.length > 0 && <T variant="small">✓ {t('bucket.theyDid', { count: done.length, list: done.slice(0, 3).map((x) => x.title).join(', ') })}</T>}
    </View>
  );
}
