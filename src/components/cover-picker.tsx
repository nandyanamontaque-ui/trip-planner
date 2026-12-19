import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';
import type { TripData, useTrip } from '@/lib/trip-data';

import { Btn, Card, Field, T } from './ui';
import { TabGlyph } from './tab-icons';
import { CoverAi } from './cover-ai';

type Api = ReturnType<typeof useTrip>;
type Hit = { thumb: string; full: string; page: string; by?: string; track?: string };

const BAD = /(flag|coat_of_arms|escudo|bandera|seal|map|locator|location|logo|icon|blason|mapa|diagram|chart|plan_|stamp|coin|banknote|postcard|postal|tarjeta|vintage|antique|engraving|lithograph|painting|drawing|illustration|manuscript|scanned|uss_|warship|\b1[5-9]\d\d\b)/i;
/** Wikidata ids for Commons "Quality image" and "Featured picture": modern, sharp, well-composed photos. */
const QUALITY = 'haswbstatement:P6731=Q63348049|P6731=Q63348069';
const NOT_OLD = '-postcard -"black and white" -vintage -antique -engraving -painting -map';

async function commonsQuery(search: string, limit: number) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=${limit}`
    + `&gsrsearch=${encodeURIComponent(search)}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1280`;
  const j = await fetch(url).then((r) => r.json()).catch(() => null);
  return Object.values(j?.query?.pages ?? {}) as any[];
}

/** Modern photos from Wikimedia Commons: quality-rated photos first, then a regular search without old scans. */
async function searchCommons(q: string): Promise<Hit[]> {
  const words = q.toLowerCase().split(/[\s,]+/).filter((w) => w.length > 2);
  const [best, more] = await Promise.all([
    commonsQuery(`${q} ${QUALITY} filemime:image/jpeg`, 40),
    commonsQuery(`${q} filemime:image/jpeg ${NOT_OLD}`, 30),
  ]);
  const score = (p: any, tier: number) => {
    const title = String(p.title ?? '').toLowerCase().replace(/_/g, ' ');
    const named = words.length ? words.filter((w) => title.includes(w)).length / words.length : 0;
    return tier * 10 + named * 5 - (p.index ?? 0) / 100;
  };
  const seen = new Set<string>();
  return [...best.map((p) => ({ p, s: score(p, 2) })), ...more.map((p) => ({ p, s: score(p, 0) }))]
    .filter(({ p }) => !BAD.test(p.title ?? '') && /\.jpe?g$/i.test(p.title ?? ''))
    .sort((a, b) => b.s - a.s)
    .map(({ p }) => p.imageinfo?.[0])
    .filter((i) => i && i.thumburl && i.width >= 1000 && i.width >= i.height * 1.05 && !seen.has(i.thumburl) && seen.add(i.thumburl))
    .slice(0, 18)
    .map((i) => ({ thumb: (i.thumburl as string).replace(/\/\d+px-/, '/330px-'), full: i.thumburl as string, page: i.descriptionurl as string }));
}

/** Pexels first (modern travel photos), Wikimedia Commons if Pexels isn't set up or finds nothing. */
async function findPhotos(q: string): Promise<Hit[]> {
  const { data, error } = await supabase.functions.invoke('photos', { body: { q } }).catch(() => ({ data: null, error: true }));
  const hits = !error && Array.isArray(data?.hits) ? (data.hits as Hit[]) : [];
  return hits.length ? hits : searchCommons(q);
}

export function CoverPicker({ d, api, onClose }: { d: TripData; api: Api; onClose: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const main = [...d.legs].sort((a, b) => b.nights - a.nights)[0];
  const start = main ? (main.country && !main.name.toLowerCase().includes(main.country.toLowerCase()) ? `${main.name} ${main.country}` : main.name) : '';
  const [q, setQ] = useState(start);
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [busy, setBusy] = useState(!!main);
  const [msg, setMsg] = useState<string | null>(null);

  const search = async (text = q) => {
    if (!text.trim()) return;
    setHits(null); setBusy(true);
    setHits(await findPhotos(text.trim()));
    setBusy(false);
  };
  useEffect(() => {
    if (!start) return;
    let live = true;
    findPhotos(start).then((h) => { if (live) { setHits(h); setBusy(false); } });
    return () => { live = false; };
  }, [start]);

  const pick = (h: Hit) => {
    // Unsplash asks apps to report when a photo is used, and to credit the photographer.
    if (h.track) supabase.functions.invoke('photos', { body: { action: 'used', track: h.track } }).catch(() => {});
    api.setCover(h.full, h.by ? `${h.page}#by=${encodeURIComponent(h.by)}` : h.page);
  };

  const upload = async () => {
    setMsg(null);
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [16, 9], quality: 0.8 });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    setBusy(true);
    try {
      const body = await (await fetch(a.uri)).arrayBuffer();
      if (body.byteLength > 5 * 1024 * 1024) { setMsg(t('cover.tooBig')); return; }
      const type = a.mimeType ?? 'image/jpeg';
      const path = `${d.trip.id}/${Date.now()}.${type.split('/')[1] === 'png' ? 'png' : 'jpg'}`;
      const up = await supabase.storage.from('covers').upload(path, body, { contentType: type, upsert: false });
      if (up.error) { setMsg(up.error.message); return; }
      const { data } = supabase.storage.from('covers').getPublicUrl(path);
      await api.setCover(data.publicUrl, null);
      onClose();
    } finally { setBusy(false); }
  };

  return (
    <Card style={{ gap: 10, marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}><TabGlyph name="photo" color={c.ink} accent={c.accent} size={20} /><T variant="bold">{t('cover.title')}</T></View>
        <Btn small kind="quiet" title={t('ai.close')} onPress={onClose} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Field value={q} onChangeText={setQ} onSubmitEditing={() => search()} placeholder={t('cover.searchPh')} accessibilityLabel={t('cover.search')} style={{ flex: 1, minWidth: 0 }} />
        <Btn small title={t('cover.search')} onPress={() => search()} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Btn small kind="ghost" title={t('cover.upload')} onPress={upload} disabled={busy} />
        {(d.trip.cover_url) && <Btn small kind="quiet" title={t('cover.auto')} onPress={() => { api.setCover(null, null); onClose(); }} />}
      </View>
      <CoverAi tripId={d.trip.id} place={main?.name ?? ''} onUse={(url) => { api.setCover(url, null); onClose(); }} />
      {msg && <T variant="small" style={{ color: c.danger }}>{msg}</T>}
      {busy && <T variant="small" style={{ color: c.mute }}>{t('common.loading')}</T>}
      {hits && hits.length === 0 && <T variant="small" style={{ color: c.mute }}>{t('cover.none')}</T>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(hits ?? []).map((h) => (
          <Pressable key={h.full} onPress={() => { pick(h); onClose(); }} accessibilityRole="button" accessibilityLabel={t('cover.pick')}
            style={({ pressed }) => ({ width: '31.5%', aspectRatio: 16 / 10, borderRadius: 10, overflow: 'hidden', opacity: pressed ? 0.7 : 1, backgroundColor: c.soft })}>
            <Image source={{ uri: h.thumb }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          </Pressable>
        ))}
      </View>
    </Card>
  );
}
