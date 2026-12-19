import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useColors } from '@/lib/theme';

import { Btn, Field, T } from './ui';

/** Ready-made tags. Custom ones are stored as 'c:<label>'. */
export const IDEA_TAGS = ['restaurant', 'cafe', 'bar', 'nightlife', 'sightseeing', 'activity', 'experience', 'daytrip', 'hike', 'nature', 'beach', 'museum', 'shopping'] as const;
export const TAG_ICON: Record<string, string> = {
  restaurant: '🍽️', cafe: '☕', bar: '🍸', nightlife: '🪩', sightseeing: '📸', activity: '🎟️', experience: '✨', daytrip: '🚐',
  hike: '🥾', nature: '🌿', beach: '🏖️', museum: '🏛️', shopping: '🛍️',
};
export const MAX_TAGS = 8;

export function useTagLabel() {
  const { t } = useTranslation();
  return (k: string) => (k.startsWith('c:') ? `🏷️ ${k.slice(2)}` : `${TAG_ICON[k] ?? '🏷️'} ${t(`ideas.tag.${k}`)}`);
}

/** Small chips showing an idea's tags. */
export function TagChips({ tags, onPress }: { tags: string[]; onPress?: (k: string) => void }) {
  const c = useColors();
  const label = useTagLabel();
  if (!tags.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {tags.map((k) => (
        <Pressable key={k} onPress={onPress ? () => onPress(k) : undefined} disabled={!onPress} accessibilityRole={onPress ? 'button' : 'text'}
          style={{ borderRadius: 12, backgroundColor: c.soft, paddingHorizontal: 9, paddingVertical: 3 }}>
          <T variant="label" style={{ fontSize: 12 }}>{label(k)}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** Pick tags: tap ready-made ones, or type your own. `known` adds custom tags already used on this trip. */
export function TagPicker({ value, onChange, known = [] }: { value: string[]; onChange: (v: string[]) => void; known?: string[] }) {
  const { t } = useTranslation();
  const c = useColors();
  const label = useTagLabel();
  const [own, setOwn] = useState('');
  const toggle = (k: string) => onChange(value.includes(k) ? value.filter((x) => x !== k) : value.length < MAX_TAGS ? [...value, k] : value);
  const add = () => {
    const name = own.trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!name) return;
    const preset = IDEA_TAGS.find((k) => t(`ideas.tag.${k}`).toLowerCase() === name.toLowerCase());
    const k = preset ?? `c:${name}`;
    if (!value.includes(k) && value.length < MAX_TAGS) onChange([...value, k]);
    setOwn('');
  };
  const all = [...IDEA_TAGS, ...new Set([...known, ...value].filter((k) => k.startsWith('c:')))];
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {all.map((k) => {
          const on = value.includes(k);
          return (
            <Pressable key={k} onPress={() => toggle(k)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} aria-checked={on}
              style={{ borderRadius: 14, borderWidth: 1, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.hero : c.card, paddingHorizontal: 10, minHeight: 30, justifyContent: 'center' }}>
              <T variant="label" style={{ fontSize: 12, color: on ? c.heroInk : c.ink }}>{label(k)}</T>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Field value={own} onChangeText={setOwn} placeholder={t('ideas.tagOwnPh')} accessibilityLabel={t('ideas.tagOwnPh')} maxLength={24}
          onSubmitEditing={add} style={{ flex: 1, minWidth: 0, width: 10, minHeight: 36 }} />
        <Btn small kind="ghost" title={t('ideas.tagAdd')} onPress={add} disabled={!own.trim()} />
      </View>
    </View>
  );
}
