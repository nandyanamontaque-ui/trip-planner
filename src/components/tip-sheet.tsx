import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { flagFor } from '@/lib/flags';
import { tipFor } from '@/lib/tipping';
import type { Leg } from '@/lib/types';
import { useColors } from '@/lib/theme';

import { Card, T } from './ui';

/** Tipping customs for every country on the trip, folded away until someone needs it. */
export function TipSheet({ legs }: { legs: Leg[] }) {
  const { t } = useTranslation();
  const c = useColors();
  const [open, setOpen] = useState(false);
  const seen = new Set<string>();
  const countries = legs.filter((l) => {
    const k = (l.country_code ?? l.country ?? '').toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (!countries.length) return null;

  return (
    <Card style={{ gap: 10 }}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <T variant="bold" style={{ flex: 1 }}>💁 {t('tips.title')}</T>
        <T variant="label" style={{ color: c.mute }}>{open ? '▾' : '▸'}</T>
      </Pressable>
      {open && (
        <>
          <T variant="small" style={{ color: c.mute }}>{t('tips.sub')}</T>
          {countries.map((l) => {
            const info = tipFor(l.country_code);
            const name = l.country ?? l.name;
            return (
              <View key={l.id} style={{ gap: 6, backgroundColor: c.soft, borderRadius: 12, padding: 12 }}>
                <T variant="bold">{flagFor(l.country_code)} {name}</T>
                {info ? (
                  <>
                    <Line icon="🍽️" label={t('tips.restL')} text={t(`tips.rest.${info.rest}`)} />
                    <Line icon="🚕" label={t('tips.taxiL')} text={t(`tips.taxi.${info.taxi}`)} />
                    <Line icon="🛏️" label={t('tips.hotelL')} text={t(`tips.hotel.${info.hotel}`)} />
                  </>
                ) : (
                  <T variant="small" style={{ color: c.mute }}>{t('tips.none', { name })}</T>
                )}
              </View>
            );
          })}
        </>
      )}
    </Card>
  );
}

function Line({ icon, label, text }: { icon: string; label: string; text: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      <T style={{ width: 22 }}>{icon}</T>
      <View style={{ flex: 1 }}>
        <T variant="label" style={{ color: c.mute }}>{label}</T>
        <T variant="small">{text}</T>
      </View>
    </View>
  );
}
