import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { fmtMoney } from '@/lib/money';
import { partySize } from '@/lib/party';
import { supabase } from '@/lib/supabase';
import type { TripData } from '@/lib/trip-data';
import { useColors } from '@/lib/theme';

import { Btn, Card, Field, T } from './ui';

/**
 * Private budget comfort. Each person privately sets what they're comfortable spending per person on this trip.
 * Nobody sees anyone else's number: the trip only sees how many answered and the shared comfort zone
 * (the lowest number, rounded down to the nearest 50), and only once at least 2 people have answered.
 */
export function BudgetComfort({ d, spentEach }: { d: TripData; spentEach: number }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const cur = d.trip.currency ?? 'USD';
  const money = (n: number) => fmtMoney(n, cur, i18n.language);
  const solo = partySize(d) <= 1;
  const [mine, setMine] = useState<number | null>(null);
  const [overlap, setOverlap] = useState<{ answered: number; comfort: number | null } | null>(null);
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState('');
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const [{ data: b }, { data: o }] = await Promise.all([
      supabase.from('budget_comfort').select('amount').eq('trip_id', d.trip.id).eq('user_id', d.me).maybeSingle(),
      supabase.rpc('budget_overlap', { p_trip: d.trip.id }),
    ]);
    setMine(b ? Number(b.amount) : null);
    const row = Array.isArray(o) ? o[0] : o;
    setOverlap(row ? { answered: row.answered ?? 0, comfort: row.comfort == null ? null : Number(row.comfort) } : null);
  }, [d.trip.id, d.me]);

  useEffect(() => { void Promise.resolve().then(load); }, [load]);

  const save = async () => {
    const n = Number(val.replace(/[^\d.]/g, ''));
    if (!(n > 0)) return;
    await supabase.from('budget_comfort').upsert({ trip_id: d.trip.id, user_id: d.me, amount: n, updated_at: new Date().toISOString() });
    setEdit(false);
    load();
  };
  const clear = async () => {
    await supabase.from('budget_comfort').delete().eq('trip_id', d.trip.id).eq('user_id', d.me);
    setEdit(false);
    load();
  };

  const target = solo ? mine : overlap?.comfort ?? null;
  const pct = target ? Math.min(1, spentEach / target) : 0;
  const over = !!target && spentEach > target;

  return (
    <Card style={{ gap: 10 }}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T variant="bold" style={{ flex: 1 }}>{solo ? `🎯 ${t('budget.titleSolo')}` : `🤫 ${t('budget.title')}`}</T>
        {!open && target != null && <T variant="label" style={{ color: over ? c.danger : c.mute }}>{money(spentEach)} / {money(target)}</T>}
        <T variant="label" style={{ color: c.mute }}>{open ? '▾' : '▸'}</T>
      </Pressable>
      {open && (
        <>
          <T variant="small" style={{ color: c.mute }}>{solo ? t('budget.subSolo') : t('budget.sub')}</T>

          {!solo && overlap && (
            <View style={{ backgroundColor: c.soft, borderRadius: 12, padding: 12, gap: 4 }}>
              <T variant="small" style={{ color: c.mute }}>{t('budget.answered', { n: overlap.answered, of: partySize(d) })}</T>
              {overlap.comfort != null
                ? <T variant="bold">{t('budget.comfort', { amount: money(overlap.comfort) })}</T>
                : <T variant="small">{t('budget.needTwo')}</T>}
            </View>
          )}

          {target != null && (
            <View style={{ gap: 6 }}>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: c.soft, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round(pct * 100)}%`, height: 8, backgroundColor: over ? c.danger : pct > 0.8 ? c.sun : c.sage }} />
              </View>
              <T variant="small" style={{ color: over ? c.danger : c.mute }}>
                {over ? t('budget.over', { spent: money(spentEach), amount: money(target) }) : t('budget.soFar', { spent: money(spentEach), left: money(target - spentEach) })}
              </T>
            </View>
          )}

          {edit || mine == null ? (
            <View style={{ gap: 6 }}>
              <T variant="label" style={{ color: c.mute }}>{t('budget.yours', { cur })}</T>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <Field value={val} onChangeText={setVal} placeholder={mine != null ? String(mine) : t('budget.examplePh')} keyboardType="decimal-pad"
                  accessibilityLabel={t('budget.yours', { cur })} style={{ flex: 1, minWidth: 0, minHeight: 40 }} />
                <Btn small title={t('common.save')} onPress={save} />
              </View>
              {!solo && <T variant="small" style={{ color: c.mute }}>🔒 {t('budget.private')}</T>}
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <T style={{ flex: 1 }}>{t('budget.yourNumber', { amount: money(mine) })}</T>
              <Btn kind="ghost" small title={t('budget.change')} onPress={() => { setVal(String(mine)); setEdit(true); }} />
              <Btn kind="quiet" small title={t('budget.remove')} onPress={clear} />
            </View>
          )}
        </>
      )}
    </Card>
  );
}
