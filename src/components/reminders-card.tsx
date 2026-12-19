import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';

import { Btn, T } from '@/components/ui';
import { pushState, sendTestPush, turnOffPush, turnOnPush, type PushState } from '@/lib/push';
import { useColors } from '@/lib/theme';

/** Settings: turn website notifications on or off for this device, and send a test. */
export function RemindersCard({ uid }: { uid: string }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => { pushState().then(setState).catch(() => setState('unsupported')); }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setNote(null);
    try { await fn(); } catch { setNote(t('common.error')); }
    setBusy(false);
  };

  if (Platform.OS !== 'web') return <T variant="small" style={{ color: c.mute }}>{t('push.appSoon')}</T>;
  if (!state) return null;

  return (
    <View style={{ gap: 10 }}>
      <T variant="small" style={{ color: c.mute }}>{t('push.what')}</T>
      {state === 'on' && <T variant="bold" style={{ color: c.hero }}>✓ {t('push.isOn')}</T>}
      {state === 'blocked' && <T variant="small">{t('push.blocked')}</T>}
      {state === 'needs-home-screen' && <T variant="small">{t('push.homeScreen')}</T>}
      {state === 'unsupported' && <T variant="small">{t('push.unsupported')}</T>}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {state === 'off' && (
          <Btn title={busy ? t('common.loading') : t('push.turnOn')} disabled={busy}
            onPress={() => run(async () => { const s = await turnOnPush(uid, i18n.language); setState(s); if (s === 'on') await sendTestPush(); })} />
        )}
        {state === 'on' && <>
          <Btn title={t('push.test')} kind="ghost" disabled={busy}
            onPress={() => run(async () => { const n = await sendTestPush(); setNote(n > 0 ? t('push.testSent') : t('common.error')); })} />
          <Btn title={t('push.turnOff')} kind="ghost" disabled={busy} onPress={() => run(async () => setState(await turnOffPush()))} />
        </>}
      </View>
      {note && <T variant="small" style={{ color: c.mute }}>{note}</T>}
    </View>
  );
}
