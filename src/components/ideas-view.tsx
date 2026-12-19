import { BucketNudge } from './bucket-nudge';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { fmtDate, legRanges } from '@/lib/dates';
import { km, searchPlaces } from '@/lib/geo';
import { stars } from '@/lib/gmaps';
import { partyMode, partySize } from '@/lib/party';
import { legColor } from '@/lib/stop-colors';
import { useColors } from '@/lib/theme';
import { legLabels, personName } from '@/lib/people';
import type { TripData, useTrip } from '@/lib/trip-data';
import type { GeoResult, Idea } from '@/lib/types';

import { Avatar } from './avatar';
import { TagChips, TagPicker, useTagLabel } from './idea-tags';
import { Btn, Card, Field, T } from './ui';

type Api = ReturnType<typeof useTrip>;
type Sort = 'votes' | 'new' | 'open';

export function memberName(d: TripData, id: string) {
  return personName(d, id);
}

export function IdeasView({ d, api }: { d: TripData; api: Api }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [link, setLink] = useState('');
  const [leg, setLeg] = useState<string | null>(d.legs[0]?.id ?? null);
  const [sort, setSort] = useState<Sort>(partyMode(partySize(d)) === 'solo' ? 'new' : 'votes');
  const [filter, setFilter] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [showTags, setShowTags] = useState(false);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const tagLabel = useTagLabel();
  const usedTags = [...new Set(d.ideas.flatMap((i) => i.tags ?? []))];
  const [edit, setEdit] = useState<{ id: string; title: string; note: string; link: string; leg: string | null; tags: string[] } | null>(null);
  const owner = d.members.find((m) => m.user_id === d.me)?.role === 'owner';
  const saveEdit = () => {
    if (!edit || !edit.title.trim()) return;
    api.editIdea(edit.id, { title: edit.title, note: edit.note, link: edit.link, leg_id: edit.leg, tags: edit.tags });
    setEdit(null);
  };
  // Where the idea is: we suggest a few spots near the stop as you type.
  const [spots, setSpots] = useState<GeoResult[]>([]);
  const [spot, setSpot] = useState<GeoResult | null>(null);
  const near = d.legs.find((l) => l.id === leg && l.lat != null && l.lon != null) ?? null;
  useEffect(() => {
    setSpot(null);
    const q = title.trim();
    if (q.length < 3 || !near) { setSpots([]); return; }
    let live = true;
    const tm = setTimeout(() => {
      searchPlaces(q, i18n.language, { lat: near.lat!, lon: near.lon! })
        .then((r) => live && setSpots(r.filter((g) => km(near.lat!, near.lon!, g.lat, g.lon) <= 80).slice(0, 3)))
        .catch(() => live && setSpots([]));
    }, 700);
    return () => { live = false; clearTimeout(tm); };
  }, [title, near?.id, i18n.language]);
  const mode = partyMode(partySize(d));
  // Cards show the stop with its dates, so two visits to the same city are easy to tell apart.
  const legName = (id: string | null) => {
    const i = d.legs.findIndex((l) => l.id === id);
    if (i < 0) return t('ideas.anyStop');
    if (d.trip.dates_set === false) return d.legs[i].name;
    const r = legRanges(d.trip.start_date, d.legs.map((l) => l.nights))[i];
    const f = (x: Date) => fmtDate(x, i18n.language, { month: 'short', day: 'numeric' });
    return `${d.legs[i].name} · ${f(r.start)}–${f(r.end)}`;
  };

  // Fair picks: who has a must-do in the plan, and how much say each person has had so far.
  const rows = d.members.map((m) => {
    const musts = d.votes.filter((v) => v.user_id === m.user_id && v.must);
    const got = musts.some((v) => d.ideas.find((i) => i.id === v.idea_id)?.place_id);
    const say = d.ideas.filter((i) => i.place_id && (i.created_by === m.user_id || d.votes.some((v) => v.idea_id === i.id && v.user_id === m.user_id))).length;
    return { id: m.user_id, name: m.profiles?.display_name || '?', musts: musts.length, got, say };
  }).sort((a, b) => Number(a.got) - Number(b.got) || a.say - b.say);
  const maxSay = Math.max(1, ...rows.map((r) => r.say));
  const gotN = rows.filter((r) => r.got).length;

  const votesFor = (i: Idea) => d.votes.filter((v) => v.idea_id === i.id);
  let list = d.ideas.filter((i) => (!filter || i.leg_id === filter) && (!tagFilter || (i.tags ?? []).includes(tagFilter)));
  list = [...list].sort((a, b) =>
    sort === 'new' ? b.created_at.localeCompare(a.created_at)
      : (sort === 'open' ? Number(!!a.place_id) - Number(!!b.place_id) : 0) || votesFor(b).length - votesFor(a).length);

  const pin = () => {
    // If only the second box was filled, treat it as the name.
    const name = title.trim() || note.trim();
    if (!name) return;
    api.addIdea({ title: name, leg_id: leg, note: title.trim() ? note.trim() : '', link: link.trim(), lat: spot?.lat ?? null, lon: spot?.lon ?? null, tags,
      ...(spot ? { address: spot.address ?? null, rating: spot.rating ?? null, rating_count: spot.rating_count ?? null, kind: spot.kind ?? null, maps_url: spot.maps_url ?? null, gplace: spot.gplace ?? null } : {}) });
    setTitle(''); setNote(''); setLink(''); setSpot(null); setSpots([]); setTags([]); setShowTags(false);
  };
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(null), 3000); };

  return (
    <View style={{ gap: 12 }}>
      <T variant="small" style={{ color: c.mute }}>{t(mode === 'solo' ? 'ideas.helpSolo' : mode === 'duo' ? 'ideas.helpDuo' : 'ideas.help')}</T>
      <BucketNudge d={d} api={api} />

      {(mode === 'crew' || mode === 'group') && <View style={{ backgroundColor: c.hero, borderRadius: 18, padding: 16, gap: 6 }}>
        <T variant="h3" style={{ color: c.heroInk }}>{t('ideas.fair')}</T>
        <T variant="small" style={{ color: c.heroMute, marginBottom: 6 }}>
          {gotN === rows.length && rows.length > 0 ? t('ideas.fairAll') : t('ideas.fairSum', { a: gotN, b: rows.length })}
        </T>
        {rows.map((r) => (
          <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}>
            <Avatar id={r.id} name={r.name} />
            <View style={{ flex: 1 }}>
              <T variant="label" style={{ color: c.heroInk }}>{r.name}{r.id === d.me ? ` (${t('people.you')})` : ''} <T variant="small" style={{ color: c.heroMute }}>· {t('ideas.say', { n: r.say })}</T></T>
              <View style={{ height: 7, borderRadius: 7, backgroundColor: '#ffffff22', marginTop: 4, overflow: 'hidden' }}>
                <View style={{ width: `${(r.say / maxSay) * 100}%`, height: '100%', backgroundColor: c.sage }} />
              </View>
            </View>
            <View style={{ borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: r.got ? c.sage : r.musts ? c.accent : '#ffffff22' }}>
              <T variant="small" style={{ fontFamily: fonts.bodyBold, color: r.got ? c.sageInk : r.musts ? c.accentInk : c.heroInk }}>
                {r.got ? t('ideas.fairIn') : r.musts ? t('ideas.fairWait') : t('ideas.fairNone')}
              </T>
            </View>
          </View>
        ))}
      </View>}

      <Card style={{ gap: 8, backgroundColor: c.soft }}>
        <Field value={title} onChangeText={setTitle} placeholder={t('ideas.titlePh')} accessibilityLabel={t('ideas.titlePh')} onSubmitEditing={pin} />
        {spots.length > 0 && (
          <View style={{ gap: 6 }}>
            <T variant="small" style={{ color: c.mute }}>{t('ideas.whereIs')}</T>
            {spots.map((g, k) => {
              const on = spot === g;
              return (
                <Pressable key={k} onPress={() => setSpot(on ? null : g)} accessibilityRole="button" accessibilityState={{ selected: on }}
                  style={{ flexDirection: 'row', gap: 8, alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.card : 'transparent', padding: 8 }}>
                  <T style={{ color: on ? c.hero : c.mute }}>{on ? '✓' : '📍'}</T>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T variant="label">{g.name}</T>
                    {(g.kind || g.rating != null) && <T variant="small">{[g.kind, stars(g.rating ?? null, g.rating_count ?? null, i18n.language)].filter(Boolean).join(' · ')}</T>}
                    <T variant="small" numberOfLines={1} style={{ color: c.mute }}>{g.label}</T>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
        <StopPicker d={d} value={leg} onChange={setLeg} label={t('ideas.stopFor')} anyLabel={t('ideas.anyStop')} />
        <Field value={note} onChangeText={setNote} placeholder={t('ideas.notePh')} accessibilityLabel={t('ideas.notePh')} />
        {showTags ? <TagPicker value={tags} onChange={setTags} known={usedTags} /> : (
          <Pressable onPress={() => setShowTags(true)} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' }}>
            <T variant="label" style={{ color: c.hero }}>🏷️ {tags.length ? tags.map(tagLabel).join(', ') : t('ideas.tagAddMany')}</T>
          </Pressable>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Field value={link} onChangeText={setLink} placeholder={t('ideas.linkPh')} accessibilityLabel={t('ideas.linkPh')} autoCapitalize="none" style={{ flex: 1, minWidth: 0, width: 10 }} />
          <Btn title={t('ideas.pin')} onPress={pin} disabled={!title.trim() && !note.trim()} />
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
        {((mode === 'solo' ? ['new', 'open'] : ['votes', 'new', 'open']) as Sort[]).map((s) => (
          <Pill key={s} on={sort === s} label={t(s === 'votes' ? 'ideas.sortVotes' : s === 'new' ? 'ideas.sortNew' : 'ideas.sortOpen')} onPress={() => setSort(s)} />
        ))}
        <View style={{ width: 12 }} />
        <Pill on={!filter} label={t('ideas.allStops')} onPress={() => setFilter(null)} />
        {d.legs.map((l) => <Pill key={l.id} on={filter === l.id} label={legLabels(d, i18n.language)[l.id]} onPress={() => setFilter(l.id)} />)}
      </View>
      {usedTags.length > 0 && (
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Pill on={!tagFilter} label={t('ideas.allTags')} onPress={() => setTagFilter(null)} />
          {usedTags.map((k) => <Pill key={k} on={tagFilter === k} label={tagLabel(k)} onPress={() => setTagFilter(tagFilter === k ? null : k)} />)}
        </View>
      )}
      {msg && <T variant="small" style={{ color: c.danger }}>{msg}</T>}

      {list.length === 0 && <Card><T style={{ color: c.mute }}>{t('ideas.empty')}</T></Card>}
      {list.map((i) => {
        const vs = votesFor(i);
        const mine = vs.find((v) => v.user_id === d.me);
        const musts = vs.filter((v) => v.must).length;
        return (
          <Card key={i.id} style={{ gap: 6, borderColor: i.place_id ? c.sage : c.line, borderLeftWidth: i.place_id ? 5 : 1 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <T variant="h3">{i.title}</T>
                {(i.kind || i.rating != null) && <T variant="small">{[i.kind, stars(i.rating ?? null, i.rating_count ?? null, i18n.language)].filter(Boolean).join(' · ')}</T>}
                <T variant="small" style={{ color: c.mute }}><T variant="small" style={{ color: legColor(d.legs, i.leg_id) ?? c.mute, fontFamily: fonts.bodyBold }}>● {legName(i.leg_id)}</T> · {t('ideas.pinnedBy', { n: memberName(d, i.created_by) })}</T>
              </View>
              {(i.created_by === d.me || owner) && edit?.id !== i.id && (
                <Pressable onPress={() => setEdit({ id: i.id, title: i.title, note: i.note ?? '', link: i.link ?? '', leg: i.leg_id, tags: i.tags ?? [] })} accessibilityRole="button" accessibilityLabel={t('ideas.edit')}
                  style={{ minHeight: 36, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' }}>
                  <T variant="label" style={{ color: c.hero }}>{t('ideas.edit')}</T>
                </Pressable>
              )}
              {i.created_by === d.me && (
                <Pressable onPress={() => api.removeIdea(i.id)} accessibilityRole="button" accessibilityLabel={t('ideas.remove')} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
                  <T style={{ color: c.mute }}>✕</T>
                </Pressable>
              )}
            </View>
            {edit?.id === i.id && (
              <View style={{ gap: 8, backgroundColor: c.soft, borderRadius: 14, padding: 10 }}>
                <Field value={edit.title} onChangeText={(v) => setEdit({ ...edit, title: v })} placeholder={t('ideas.titlePh')} accessibilityLabel={t('ideas.titlePh')} onSubmitEditing={saveEdit} />
                <Field value={edit.note} onChangeText={(v) => setEdit({ ...edit, note: v })} placeholder={t('ideas.notePh')} accessibilityLabel={t('ideas.notePh')} multiline />
                <Field value={edit.link} onChangeText={(v) => setEdit({ ...edit, link: v })} placeholder={t('ideas.linkPh')} accessibilityLabel={t('ideas.linkPh')} autoCapitalize="none" />
                <TagPicker value={edit.tags} onChange={(v) => setEdit({ ...edit, tags: v })} known={usedTags} />
                {!i.place_id && <StopPicker d={d} value={edit.leg} onChange={(v) => setEdit({ ...edit, leg: v })} label={t('ideas.stopFor')} anyLabel={t('ideas.anyStop')} />}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Btn small title={t('common.save')} onPress={saveEdit} disabled={!edit.title.trim()} />
                  <Btn small kind="quiet" title={t('common.cancel')} onPress={() => setEdit(null)} />
                </View>
              </View>
            )}
            {edit?.id !== i.id && <TagChips tags={i.tags ?? []} onPress={(k) => setTagFilter(k)} />}
            {edit?.id !== i.id && i.note ? <T>{i.note}</T> : null}
            {i.link && /^https?:\/\//i.test(i.link) ? (
              <Pressable onPress={() => Linking.openURL(i.link!)} accessibilityRole="link"><T variant="small" style={{ textDecorationLine: 'underline' }} numberOfLines={1}>{i.link}</T></Pressable>
            ) : null}
            {i.address ? <T variant="small" style={{ color: c.mute }} numberOfLines={1}>📍 {i.address}</T> : null}
            {i.maps_url ? (
              <Pressable onPress={() => Linking.openURL(i.maps_url!)} accessibilityRole="link" style={{ alignSelf: 'flex-start' }}>
                <T variant="small" style={{ color: c.hero, fontFamily: fonts.bodyBold }}>{t('places.openMaps')} ↗</T>
              </Pressable>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 4 }}>
              {mode !== 'solo' && <Toggle on={!!mine} label={`▲ ${t('ideas.vote')} · ${vs.length}`} tone="accent" onPress={() => api.toggleVote(i.id)} />}
              {mode === 'duo' && vs.length >= 2 && <T variant="label" style={{ color: c.sage, fontFamily: fonts.bodyBold }}>♥ {t('ideas.both')}</T>}
              {mode !== 'solo' && <Toggle on={!!mine?.must} label={`★ ${t('ideas.must')}${musts ? ` · ${musts}` : ''}`} tone="hero"
                onPress={async () => { if (!(await api.toggleMust(i.id))) flash(t('ideas.mustMax')); }} />}
              <Toggle on={!!i.place_id} label={i.place_id ? `✓ ${t('ideas.inPlan')}` : t('ideas.addPlan')} tone="sage"
                onPress={() => (i.leg_id || i.place_id ? api.togglePlan(i) : flash(t('ideas.needStop')))} />
              <View style={{ flexDirection: 'row', marginLeft: 'auto', display: mode === 'solo' ? 'none' : 'flex' }}>
                {vs.slice(0, 8).map((v, k) => (
                  <View key={v.user_id} style={{ marginLeft: k ? -8 : 0 }}><Avatar id={v.user_id} name={memberName(d, v.user_id)} size={26} ring={c.card} /></View>
                ))}
              </View>
            </View>
          </Card>
        );
      })}
    </View>
  );
}

export function StopPicker({ d, value, onChange, label, anyLabel }: { d: TripData; value: string | null; onChange: (v: string | null) => void; label: string; anyLabel: string }) {
  const { i18n } = useTranslation();
  const names = legLabels(d, i18n.language);
  return (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
      {d.legs.map((l) => <Pill key={l.id} on={value === l.id} label={names[l.id]} onPress={() => onChange(l.id)} />)}
      <Pill on={value === null} label={anyLabel} onPress={() => onChange(null)} />
    </View>
  );
}

function Pill({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ borderRadius: 20, borderWidth: 1, borderColor: on ? c.ink : c.line, backgroundColor: on ? c.ink : c.card, paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' }}>
      <T variant="label" style={{ color: on ? c.bg : c.ink }}>{label}</T>
    </Pressable>
  );
}

function Toggle({ on, label, onPress, tone }: { on: boolean; label: string; onPress: () => void; tone: 'accent' | 'hero' | 'sage' }) {
  const c = useColors();
  const bg = tone === 'accent' ? c.accent : tone === 'hero' ? c.hero : c.sage;
  const fg = tone === 'accent' ? c.accentInk : tone === 'hero' ? c.heroInk : c.sageInk;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={({ pressed }) => ({ borderRadius: 22, borderWidth: 1, borderColor: on ? bg : c.line, backgroundColor: on ? bg : c.card, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center', opacity: pressed ? 0.75 : 1 })}>
      <T variant="label" style={{ color: on ? fg : c.ink, fontFamily: fonts.bodyBold }}>{label}</T>
    </Pressable>
  );
}
