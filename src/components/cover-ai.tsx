import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';

import { PremiumLink, TripPassButton } from './premium';
import { Btn, Field, T } from './ui';

type Status = { plan: 'free' | 'premium' | 'plus'; used: number; limit: number; ready: boolean };

/** Premium: make a trip cover with AI from a short description. Shows a preview before it becomes the cover. */
export function CoverAi({ tripId, place, onUse }: { tripId: string; place: string; onUse: (url: string) => void }) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [st, setSt] = useState<Status | null>(null);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    supabase.functions.invoke('cover-ai', { body: { action: 'status', trip_id: tripId } })
      .then(({ data }) => { if (live && data?.plan) setSt(data as Status); });
    return () => { live = false; };
  }, [tripId]);

  const where = place || t('coverAi.yourTrip');
  const ideas = [
    t('coverAi.i1', { p: where }), t('coverAi.i2', { p: where }), t('coverAi.i3', { p: where }),
    t('coverAi.i4', { p: where }), t('coverAi.i5', { p: where }),
  ];

  const make = async () => {
    setBusy(true); setErr(null); setUrl(null);
    const { data, error } = await supabase.functions.invoke('cover-ai', { body: { action: 'make', trip_id: tripId, prompt: prompt.trim(), lang: i18n.language } });
    let code = data?.error as string | undefined;
    if (error) {
      const ctx = (error as { context?: Response }).context;
      code = ctx ? (await ctx.json().catch(() => ({})))?.error : 'failed';
    }
    if (data?.url && !code) {
      setUrl(data.url);
      setSt((s) => (s ? { ...s, used: data.used ?? s.used + 1 } : s));
    } else setErr(t(`coverAi.err.${['limit', 'blocked', 'busy', 'setup', 'premium_only'].includes(code ?? '') ? code : 'failed'}`));
    setBusy(false);
  };

  if (!st) return null;
  const left = Math.max(0, st.limit - st.used);

  return (
    <View style={{ gap: 8, padding: 12, borderRadius: 14, backgroundColor: c.soft }}>
      <View style={{ gap: 2 }}>
        <T variant="bold">✦ {t('coverAi.title')}</T>
        <T variant="small" style={{ color: c.mute }}>
          {st.plan === 'free' ? t('coverAi.premiumSub') : t('coverAi.left', { n: left, of: st.limit })}
        </T>
      </View>
      {st.plan === 'free' ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
          <TripPassButton tripId={tripId} />
          <PremiumLink />
        </View>
      ) : !st.ready ? (
        <T variant="small" style={{ color: c.mute }}>{t('coverAi.soon')}</T>
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {ideas.map((x) => (
              <Pressable key={x} onPress={() => setPrompt(x)} accessibilityRole="button"
                style={({ pressed }) => ({ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: prompt === x ? c.hero : c.line, backgroundColor: c.card, opacity: pressed ? 0.7 : 1 })}>
                <T variant="small">{x}</T>
              </Pressable>
            ))}
          </View>
          <Field value={prompt} onChangeText={setPrompt} placeholder={t('coverAi.ph', { p: where })} accessibilityLabel={t('coverAi.title')} multiline style={{ minHeight: 64 }} />
          <Btn title={busy ? t('coverAi.making') : url ? t('coverAi.again') : t('coverAi.make')} disabled={busy || prompt.trim().length < 3 || left === 0} onPress={make} />
          {busy && <T variant="small" style={{ color: c.mute }}>{t('coverAi.wait')}</T>}
          {err && <T variant="small" style={{ color: c.danger }}>{err}</T>}
          {url && (
            <View style={{ gap: 8 }}>
              <Image source={{ uri: url }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 12 }} resizeMode="cover" accessibilityLabel={prompt} />
              <Btn title={t('coverAi.use')} onPress={() => onUse(url)} />
            </View>
          )}
        </>
      )}
    </View>
  );
}
