import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';

import { useColors } from '@/lib/theme';

import { Btn, T } from './ui';

const ENTRY = /\/_expo\/static\/js\/web\/entry-[a-f0-9]+\.js/;

/** On the website: when a new version of Sendera goes live, offer a refresh instead of quietly running old code. */
export function UpdateBanner() {
  const { t } = useTranslation();
  const c = useColors();
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const mine = [...document.scripts].map((s) => s.src.match(ENTRY)?.[0]).find(Boolean);
    if (!mine) return; // dev server
    let stop = false;
    const check = async () => {
      if (stop || document.visibilityState === 'hidden') return;
      try {
        const html = await (await fetch(`/index.html?v=${Date.now()}`, { cache: 'no-store' })).text();
        const live = html.match(ENTRY)?.[0];
        if (live && live !== mine) setFresh(true);
      } catch { /* offline: try again later */ }
    };
    const timer = setInterval(check, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', check);
    return () => { stop = true; clearInterval(timer); document.removeEventListener('visibilitychange', check); };
  }, []);
  if (!fresh) return null;
  return (
    <View role="status" style={{ position: 'absolute', left: 12, right: 12, bottom: 16, alignItems: 'center', pointerEvents: 'box-none' }}>
      <View style={{ maxWidth: 520, width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.hero, borderRadius: 14, padding: 12, boxShadow: '0 6px 24px rgba(0,0,0,0.25)' }}>
        <T variant="small" style={{ color: c.heroInk, flex: 1 }}>✨ {t('common.updated')}</T>
        <Btn small title={t('common.refresh')} onPress={() => window.location.reload()} />
        <Btn small kind="quiet" title={t('common.later')} color={c.heroInk} onPress={() => setFresh(false)} />
      </View>
    </View>
  );
}
