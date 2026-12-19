import { useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { addDays, fmtDate, nightsBetween, parseDay, toDay, today } from '@/lib/dates';
import { partySize } from '@/lib/party';
import { useColors } from '@/lib/theme';
import type { Todo, TodoInput, TripData, useTrip } from '@/lib/trip-data';

import { DateField } from './date-field';
import { TabGlyph } from './tab-icons';
import { Btn, Card, Field, T } from './ui';

type Api = ReturnType<typeof useTrip>;

/** Ideas for things most trips need, with a sensible "by" date before the trip starts. */
function suggestions(d: TripData, t: TFunction, have: Set<string>) {
  const start = d.trip.dates_set === false ? null : d.trip.start_date;
  const before = (days: number) => {
    if (!start) return null;
    const due = toDay(addDays(parseDay(start), -days));
    return due >= today() ? due : null;
  };
  const countries = [...new Set(d.legs.map((l) => l.country).filter((x): x is string => !!x))];
  const list = [
    ...countries.map((country) => ({ title: t('todo.sug.visa', { country }), due: before(30) })),
    { title: t('todo.sug.passport'), due: before(60) },
    { title: t('todo.sug.insurance'), due: before(14) },
    { title: t('todo.sug.bank'), due: before(3) },
    { title: t('todo.sug.maps'), due: before(1) },
  ];
  return list.filter((x) => !have.has(x.title.toLowerCase())).slice(0, 5);
}

function TodoForm({ d, initial, onSave, onCancel }: {
  d: TripData; initial?: Todo; onSave: (x: TodoInput) => void; onCancel?: () => void;
}) {
  const { t } = useTranslation();
  const c = useColors();
  const group = partySize(d) > 1;
  const [title, setTitle] = useState(initial?.title ?? '');
  const [due, setDue] = useState(initial?.due_date ?? '');
  const [personal, setPersonal] = useState(initial ? !!initial.owner_id : !group);
  const [who, setWho] = useState<string | null>(initial?.assignee_id ?? null);
  const [showSug, setShowSug] = useState(!initial);
  const have = new Set(d.todos.map((x) => x.title.toLowerCase()));
  const sug = initial ? [] : suggestions(d, t, have);

  const save = () => {
    if (!title.trim()) return;
    onSave({ title, due_date: due || null, personal, assignee_id: personal ? null : who });
    if (!initial) { setTitle(''); setDue(''); setWho(null); }
  };
  const pill = (on: boolean) => ({
    borderRadius: 999, borderWidth: 1, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.soft : 'transparent', paddingHorizontal: 12, paddingVertical: 6,
  });

  return (
    <View style={{ gap: 8 }}>
      <Field value={title} onChangeText={setTitle} placeholder={t('todo.ph')} onSubmitEditing={save} maxLength={160} accessibilityLabel={t('todo.what')} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <T variant="label" style={{ color: c.mute }}>{t('todo.by')}</T>
        <DateField value={due} onChange={setDue} label={t('todo.by')} />
        {!!due && <Btn small kind="quiet" title={t('todo.noDate')} onPress={() => setDue('')} />}
      </View>
      {group && (
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {([false, true] as const).map((p) => (
            <Pressable key={String(p)} onPress={() => setPersonal(p)} accessibilityRole="radio" accessibilityState={{ checked: personal === p }} aria-checked={personal === p} style={pill(personal === p)}>
              <T variant="label" style={{ color: personal === p ? c.hero : c.mute }}>{p ? t('todo.mine') : t('todo.shared')}</T>
            </Pressable>
          ))}
        </View>
      )}
      {group && !personal && (
        <View style={{ gap: 6 }}>
          <T variant="label" style={{ color: c.mute }}>{t('todo.who')}</T>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {[{ id: null as string | null, name: t('todo.anyone') }, ...d.members.map((m) => ({ id: m.user_id as string | null, name: m.user_id === d.me ? t('todo.me') : m.profiles?.display_name ?? '?' }))].map((o) => (
              <Pressable key={o.id ?? 'any'} onPress={() => setWho(o.id)} accessibilityRole="radio" accessibilityState={{ checked: who === o.id }} aria-checked={who === o.id} style={pill(who === o.id)}>
                <T variant="label" style={{ color: who === o.id ? c.hero : c.mute }}>{o.name}</T>
              </Pressable>
            ))}
          </View>
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
        {onCancel && <Btn small kind="quiet" title={t('common.cancel')} onPress={onCancel} />}
        <Btn small title={initial ? t('common.save') : t('todo.add')} onPress={save} disabled={!title.trim()} />
      </View>
      {showSug && sug.length > 0 && (
        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T variant="label" style={{ color: c.mute, flex: 1 }}>{t('todo.ideas')}</T>
            <Btn small kind="quiet" title={t('todo.hideIdeas')} onPress={() => setShowSug(false)} />
          </View>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            {sug.map((x) => (
              <Pressable key={x.title} onPress={() => { setTitle(x.title); setDue(x.due ?? ''); }} accessibilityRole="button"
                style={{ borderRadius: 999, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line, paddingHorizontal: 12, paddingVertical: 6 }}>
                <T variant="label" style={{ color: c.ink }}>+ {x.title}</T>
              </Pressable>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

/** Trip to-dos with "by" dates: apply for the visa, buy insurance. Shared with the group, or just for you. */
export function TodoList({ d, api }: { d: TripData; api: Api }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const group = partySize(d) > 1;
  const [open, setOpen] = useState(true);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const now = today();

  const byDue = (a: Todo, b: Todo) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || a.created_at.localeCompare(b.created_at);
  const left = d.todos.filter((x) => !x.done).sort(byDue);
  const done = d.todos.filter((x) => x.done);
  const late = left.filter((x) => x.due_date && x.due_date < now).length;
  const name = (id: string | null) => (id === d.me ? t('todo.me') : d.members.find((m) => m.user_id === id)?.profiles?.display_name ?? null);

  const dueText = (x: Todo) => {
    if (!x.due_date) return null;
    const n = nightsBetween(now, x.due_date);
    const when = fmtDate(parseDay(x.due_date), i18n.language, { month: 'short', day: 'numeric', year: x.due_date.slice(0, 4) === now.slice(0, 4) ? undefined : 'numeric' });
    if (x.done) return { text: t('todo.dueOn', { when }), tone: c.mute };
    if (n < 0) return { text: t('todo.late', { when, count: -n }), tone: c.danger };
    if (n === 0) return { text: t('todo.today'), tone: c.ink };
    if (n <= 7) return { text: t('todo.soon', { when, count: n }), tone: c.ink };
    return { text: t('todo.dueIn', { when, count: n }), tone: c.mute };
  };

  const row = (x: Todo) => {
    if (editing === x.id) {
      return (
        <View key={x.id} style={{ backgroundColor: c.soft, borderRadius: 12, padding: 10 }}>
          <TodoForm d={d} initial={x} onCancel={() => setEditing(null)} onSave={(v) => { api.editTodo(x.id, v); setEditing(null); }} />
        </View>
      );
    }
    const due = dueText(x);
    const who = x.owner_id ? (group ? t('todo.onlyYou') : null) : x.assignee_id ? name(x.assignee_id) : null;
    return (
      <View key={x.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: 44 }}>
        <Pressable onPress={() => api.toggleTodo(x.id, !x.done)} accessibilityRole="checkbox" accessibilityState={{ checked: x.done }} aria-checked={x.done} accessibilityLabel={x.title}
          hitSlop={8} style={{ paddingTop: 2 }}>
          <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: x.done ? c.hero : due?.tone === c.danger ? c.danger : c.line, backgroundColor: x.done ? c.hero : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {x.done && <T variant="label" style={{ color: c.heroInk }}>✓</T>}
          </View>
        </Pressable>
        <Pressable onPress={() => setEditing(x.id)} accessibilityRole="button" accessibilityLabel={t('todo.edit', { item: x.title })} style={{ flex: 1, gap: 2 }}>
          <T style={{ color: x.done ? c.mute : c.ink, textDecorationLine: x.done ? 'line-through' : 'none' }}>{x.title}</T>
          {(due || who) && (
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
              {due && <T variant="small" style={{ color: due.tone }}>{due.text}</T>}
              {who && <T variant="small" style={{ color: c.mute }}>{x.owner_id ? who : x.assignee_id === d.me ? t('todo.yours') : t('todo.for', { name: who })}</T>}
            </View>
          )}
        </Pressable>
        <Pressable onPress={() => api.removeTodo(x.id)} accessibilityRole="button" accessibilityLabel={t('todo.remove', { item: x.title })}
          style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ color: c.mute }}>✕</T>
        </Pressable>
      </View>
    );
  };

  return (
    <Card style={{ gap: 10 }}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <TabGlyph name="todo" color={c.ink} accent={c.accent} size={22} />
        <T variant="h3" style={{ flex: 1 }}>{t('todo.title')}</T>
        {late > 0 && <T variant="label" style={{ color: c.danger }}>{t('todo.lateCount', { count: late })}</T>}
        {d.todos.length > 0 && <T variant="label" style={{ color: c.mute }}>{t('todo.count', { done: done.length, total: d.todos.length })}</T>}
        <T style={{ color: c.mute }}>{open ? '▾' : '▸'}</T>
      </Pressable>
      {open && <>
        {d.todos.length === 0 && <T variant="small" style={{ color: c.mute }}>{group ? t('todo.empty') : t('todo.emptySolo')}</T>}
        {left.map(row)}
        {done.length > 0 && (
          <Pressable onPress={() => setShowDone(!showDone)} accessibilityRole="button" accessibilityState={{ expanded: showDone }}>
            <T variant="label" style={{ color: c.mute }}>{showDone ? t('todo.hideDone') : t('todo.showDone', { count: done.length })}</T>
          </Pressable>
        )}
        {showDone && done.map(row)}
        {adding
          ? <View style={{ backgroundColor: c.soft, borderRadius: 12, padding: 10 }}>
              <TodoForm d={d} onCancel={() => setAdding(false)} onSave={(v) => api.addTodo(v)} />
            </View>
          : <Btn small kind="ghost" title={`+ ${t('todo.add')}`} onPress={() => setAdding(true)} style={{ alignSelf: 'flex-start' }} />}
      </>}
    </Card>
  );
}
