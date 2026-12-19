import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { latestThought, namesSoFar, type Progress } from '@/lib/brainstorm';
import { useColors } from '@/lib/theme';

import { T } from './ui';

/** Live view of what the AI is doing: its latest thought and the places it has started writing about. */
export function AiProgress({ p, fallback }: { p: Progress | null; fallback: string }) {
  const { t } = useTranslation();
  const c = useColors();
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const thought = p ? latestThought(p.thinking) : '';
  const names = p ? namesSoFar(p.text) : [];
  const writing = names.length > 0;
  const searches = p?.searches ?? [];
  const sites = p?.sites ?? [];
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: 12, backgroundColor: c.soft }}>
      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <ActivityIndicator color={c.mute} />
        <T variant="bold" style={{ flex: 1 }}>{writing ? t('ai.writing') : searches.length ? t('ai.searching') : thought ? t('ai.thinkingNow') : fallback}</T>
        <T variant="small" style={{ color: c.mute }}>{secs}s</T>
      </View>
      {searches.map((q, i) => (
        <T key={i} variant="small" style={{ opacity: i === searches.length - 1 ? 1 : 0.7 }}>{i === searches.length - 1 ? '🔎' : '✓'} {q}</T>
      ))}
      {sites.length > 0 && <T variant="small" style={{ color: c.mute }}>{t('ai.lookedAt', { list: sites.slice(-8).join(', ') })}</T>}
      {!!thought && !writing && <T variant="small" style={{ color: c.mute, fontStyle: 'italic' }}>{thought}</T>}
      {writing && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {names.map((n, i) => (
            <View key={n} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: c.card, opacity: i === names.length - 1 ? 1 : 0.75 }}>
              <Text style={{ color: c.ink, fontFamily: fonts.bodyMed, fontSize: 13 }}>{i === names.length - 1 ? `✍️ ${n}` : `✓ ${n}`}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
