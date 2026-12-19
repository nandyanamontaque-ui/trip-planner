import { useTranslation } from 'react-i18next';

import type { TripData } from '@/lib/trip-data';
import { useColors } from '@/lib/theme';

import { Card, T } from './ui';

// The iPhone map (react-native-maps) comes with the iOS stage. The web map is in map-view.web.tsx.
export function MapView(_: { d: TripData; api?: unknown }) {
  const { t } = useTranslation();
  const c = useColors();
  return <Card><T style={{ color: c.mute }}>{t('map.nativeSoon')}</T></Card>;
}
