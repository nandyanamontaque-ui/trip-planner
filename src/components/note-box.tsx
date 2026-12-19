import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useColors } from '@/lib/theme';

import { Btn, Card, Field, T } from './ui';

/** A shared note anyone on the trip can add or edit: tap to write, tap the note to change it. */
export function NoteBox({ text, onSave, addLabel, placeholder, label }: {
  text: string; onSave: (body: string) => void; addLabel: string; placeholder: string; label: string;
}) {
  const { t } = useTranslation();
  const c = useColors();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(text);
  if (editing) {
    return (
      <View style={{ gap: 6 }}>
        <Field value={draft} onChangeText={setDraft} multiline maxLength={2000} placeholder={placeholder} accessibilityLabel={label}
          style={{ minHeight: 80, textAlignVertical: 'top' }} autoFocus />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn small title={t('common.save')} onPress={() => { onSave(draft.trim()); setEditing(false); }} />
          <Btn small kind="ghost" title={t('common.cancel')} onPress={() => { setDraft(text); setEditing(false); }} />
        </View>
      </View>
    );
  }
  if (!text) {
    return (
      <Pressable onPress={() => { setDraft(''); setEditing(true); }} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
        <T variant="label" style={{ color: c.mute }}>📝 {addLabel}</T>
      </Pressable>
    );
  }
  return (
    <Pressable onPress={() => { setDraft(text); setEditing(true); }} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={t('days.editNote')}
      style={{ backgroundColor: c.soft, borderRadius: 10, padding: 10, flexDirection: 'row', gap: 8 }}>
      <T>📝</T>
      <T variant="small" style={{ flex: 1, lineHeight: 20 }}>{text}</T>
    </Pressable>
  );
}

/** Notes for the whole trip, like a shopping list. Stored as day -1 in the shared day notes. */
export function TripNote({ text, onSave }: { text: string; onSave: (body: string) => void }) {
  const { t } = useTranslation();
  return (
    <Card style={{ gap: 8, marginBottom: 12 }}>
      <T variant="h3">{t('tripNote.title')}</T>
      <NoteBox text={text} onSave={onSave} addLabel={t('tripNote.add')} placeholder={t('tripNote.ph')} label={t('tripNote.title')} />
    </Card>
  );
}
