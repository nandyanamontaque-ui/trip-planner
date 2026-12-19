import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { partySize } from '@/lib/party';
import { useColors } from '@/lib/theme';
import type { PackingItem, TripData, useTrip } from '@/lib/trip-data';

import { Btn, Card, Field, T } from './ui';

type Api = ReturnType<typeof useTrip>;

/** Things to bring. Shared items everyone sees and can tick off, plus a private list just for you. */
export function PackingList({ d, api }: { d: TripData; api: Api }) {
  const { t } = useTranslation();
  const c = useColors();
  const group = partySize(d) > 1;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [personal, setPersonal] = useState(!group);
  const shared = d.packing.filter((x) => !x.owner_id);
  const mine = d.packing.filter((x) => x.owner_id === d.me);
  const done = d.packing.filter((x) => x.done).length;

  const add = () => {
    const label = text.trim();
    if (!label) return;
    api.addPacking(label, personal);
    setText('');
  };

  const row = (x: PackingItem) => (
    <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
      <Pressable onPress={() => api.togglePacking(x.id, !x.done)} accessibilityRole="checkbox" accessibilityState={{ checked: x.done }} accessibilityLabel={x.label}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
        <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: x.done ? c.hero : c.line, backgroundColor: x.done ? c.hero : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {x.done && <T variant="label" style={{ color: c.heroInk }}>✓</T>}
        </View>
        <T style={{ flex: 1, color: x.done ? c.mute : c.ink, textDecorationLine: x.done ? 'line-through' : 'none' }}>{x.label}</T>
      </Pressable>
      <Pressable onPress={() => api.removePacking(x.id)} accessibilityRole="button" accessibilityLabel={t('packing.remove', { item: x.label })}
        style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
        <T style={{ color: c.mute }}>✕</T>
      </Pressable>
    </View>
  );

  return (
    <Card style={{ gap: 10 }}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T variant="h3" style={{ flex: 1 }}>🎒 {t('packing.title')}</T>
        {d.packing.length > 0 && <T variant="label" style={{ color: c.mute }}>{t('packing.count', { done, total: d.packing.length })}</T>}
        <T style={{ color: c.mute }}>{open ? '▾' : '▸'}</T>
      </Pressable>
      {open && <>
        <T variant="small" style={{ color: c.mute }}>{group ? t('packing.sub') : t('packing.subSolo')}</T>
        {group && <>
          <T variant="label" style={{ color: c.mute }}>{t('packing.shared')}</T>
          {shared.length ? shared.map(row) : <T variant="small" style={{ color: c.mute }}>{t('packing.emptyShared')}</T>}
          <T variant="label" style={{ color: c.mute, marginTop: 4 }}>{t('packing.mine')}</T>
        </>}
        {mine.length ? mine.map(row) : <T variant="small" style={{ color: c.mute }}>{t('packing.emptyMine')}</T>}
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Field value={text} onChangeText={setText} placeholder={t('packing.ph')} onSubmitEditing={add} maxLength={120}
            accessibilityLabel={t('packing.add')} style={{ flex: 1, minWidth: 0, width: 10 }} />
          <Btn title="+" onPress={add} disabled={!text.trim()} />
        </View>
        {group && (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {([false, true] as const).map((p) => (
              <Pressable key={String(p)} onPress={() => setPersonal(p)} accessibilityRole="radio" accessibilityState={{ checked: personal === p }} aria-checked={personal === p}
                style={{ borderRadius: 999, borderWidth: 1, borderColor: personal === p ? c.hero : c.line, backgroundColor: personal === p ? c.soft : 'transparent', paddingHorizontal: 12, paddingVertical: 6 }}>
                <T variant="label" style={{ color: personal === p ? c.hero : c.mute }}>{p ? `🔒 ${t('packing.toMine')}` : `👯 ${t('packing.toShared')}`}</T>
              </Pressable>
            ))}
          </View>
        )}
      </>}
    </Card>
  );
}
