import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { loadBucketsOf, tripCountries, VIBE_ICON, type BucketItem } from '@/lib/bucket';
import { codeFromName } from '@/lib/flags';
import { useColors } from '@/lib/theme';
import type { TripData, useTrip } from '@/lib/trip-data';

import { Btn, T } from './ui';

type Api = ReturnType<typeof useTrip>;
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** "On your bucket list": dreams of people on this trip that happen where the trip goes, one tap to add as an idea. */
export function BucketNudge({ d, api }: { d: TripData; api: Api }) {
  const { t } = useTranslation();
  const c = useColors();
  const [items, setItems] = useState<BucketItem[]>([]);
  const [added, setAdded] = useState<string[]>([]);
  const memberKey = d.members.map((m) => m.user_id).sort().join(',');

  useEffect(() => {
    let live = true;
    loadBucketsOf(memberKey ? memberKey.split(',') : []).then((x) => { if (live) setItems(x); }).catch(() => {});
    return () => { live = false; };
  }, [memberKey]);

  const codes = tripCountries(d.legs);
  const legFor = (it: BucketItem) => {
    const p = fold(it.place ?? '');
    return d.legs.find((l) => p && (p.includes(fold(l.name)) || fold(l.name).includes(p)))
      ?? d.legs.find((l) => it.country_code && (l.country_code ?? (l.country ? codeFromName(l.country) : null)) === it.country_code);
  };
  const ideaTitles = new Set(d.ideas.map((i) => fold(i.title)));
  const hits = items.filter((it) => (legFor(it) || (it.country_code && codes.includes(it.country_code))) && !ideaTitles.has(fold(it.title)) && !added.includes(it.id));
  if (!hits.length) return null;

  const nameOf = (uid: string) => (uid === d.me ? null : d.members.find((m) => m.user_id === uid)?.profiles?.display_name?.split(' ')[0] ?? null);
  const add = async (it: BucketItem) => {
    setAdded((a) => [...a, it.id]);
    const who = nameOf(it.user_id);
    await api.addIdea({ title: it.title, leg_id: legFor(it)?.id ?? null, note: who ? t('bucket.nudgeNoteThem', { name: who }) : t('bucket.nudgeNote'), link: '' });
  };

  return (
    <View style={{ gap: 8, padding: 14, borderRadius: 18, backgroundColor: c.soft, borderWidth: 1, borderColor: c.line }}>
      <T variant="h3">✦ {t('bucket.nudgeTitle')}</T>
      <T variant="small" style={{ color: c.mute }}>{t('bucket.nudgeSub')}</T>
      {hits.slice(0, 6).map((it) => {
        const who = nameOf(it.user_id);
        return (
          <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T variant="bold">{it.vibe ? `${VIBE_ICON[it.vibe]} ` : ''}{it.title}</T>
              <T variant="small" style={{ color: c.mute }}>{who ? t('bucket.theirDream', { name: who }) : t('bucket.yourDream')}</T>
            </View>
            <Btn small title={t('bucket.addIdea')} onPress={() => add(it)} />
          </View>
        );
      })}
    </View>
  );
}
