import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';
import type { TripData, useTrip } from '@/lib/trip-data';

import { Btn, Card, Field, T } from './ui';
import { TabGlyph } from './tab-icons';

type Api = ReturnType<typeof useTrip>;
type Hit = { thumb: string; full: string; page: string };

const BAD = /(flag|coat_of_arms|escudo|bandera|seal|map|locator|location|logo|icon|blason|mapa|diagram|chart|plan_|stamp|coin|banknote)/i;

/** Free photos from Wikimedia Commons, searched by place or vibe ("Barcelona", "Asia beach"). */
async function searchCommons(q: string): Promise<Hit[]> {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrnamespace=6&gsrlimit=24`
    + `&gsrsearch=${encodeURIComponent(`${q} filetype:bitmap`)}&prop=imageinfo&iiprop=url|size&iiurlwidth=1280`;
  const j = await fetch(url).then((r) => r.json()).catch(() => null);
  const pages = Object.values(j?.query?.pages ?? {}) as any[];
  return pages
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .filter((p) => !BAD.test(p.title ?? '') && /\.jpe?g$/i.test(p.title ?? ''))
    .map((p) => p.imageinfo?.[0])
    .filter((i) => i && i.width >= 1000 && i.width >= i.height)
    .slice(0, 18)
    .map((i) => ({ thumb: (i.thumburl as string).replace(/\/\d+px-/, '/330px-'), full: i.thumburl as string, page: i.descriptionurl as string }));
}

export function CoverPicker({ d, api, onClose }: { d: TripData; api: Api; onClose: () => void }) {
  const { t } = useTranslation();
  const c = useColors();
  const main = [...d.legs].sort((a, b) => b.nights - a.nights)[0];
  const [q, setQ] = useState(main?.name ?? '');
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [busy, setBusy] = useState(!!main);
  const [msg, setMsg] = useState<string | null>(null);

  const search = async (text = q) => {
    if (!text.trim()) return;
    setHits(null); setBusy(true);
    setHits(await searchCommons(text.trim()));
    setBusy(false);
  };
  useEffect(() => {
    if (!main) return;
    let live = true;
    searchCommons(main.name).then((h) => { if (live) { setHits(h); setBusy(false); } });
    return () => { live = false; };
  }, [main?.name]); // eslint-disable-line react-hooks/exhaustive-deps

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
      {msg && <T variant="small" style={{ color: c.danger }}>{msg}</T>}
      {busy && <T variant="small" style={{ color: c.mute }}>{t('common.loading')}</T>}
      {hits && hits.length === 0 && <T variant="small" style={{ color: c.mute }}>{t('cover.none')}</T>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {(hits ?? []).map((h) => (
          <Pressable key={h.full} onPress={() => { api.setCover(h.full, h.page); onClose(); }} accessibilityRole="button" accessibilityLabel={t('cover.pick')}
            style={({ pressed }) => ({ width: '31.5%', aspectRatio: 16 / 10, borderRadius: 10, overflow: 'hidden', opacity: pressed ? 0.7 : 1, backgroundColor: c.soft })}>
            <Image source={{ uri: h.thumb }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
          </Pressable>
        ))}
      </View>
    </Card>
  );
}
