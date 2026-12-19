import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Share, View } from 'react-native';
import { router } from 'expo-router';

import { APP_NAME, WEB_URL } from '@/lib/config';
import { partyMode, partySize } from '@/lib/party';
import { useColors } from '@/lib/theme';
import type { TripData, useTrip } from '@/lib/trip-data';

import { Avatar } from './avatar';
import { Btn, T } from './ui';

export function PeopleBar({ d, api }: { d: TripData; api: ReturnType<typeof useTrip> }) {
  const { t } = useTranslation();
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [arm, setArm] = useState(false);
  useEffect(() => { if (!arm) return; const x = setTimeout(() => setArm(false), 4000); return () => clearTimeout(x); }, [arm]);
  const link = `${WEB_URL}/join/${d.trip.invite_code}`;
  const isOwner = d.trip.created_by === d.me;
  const size = partySize(d);
  const mode = partyMode(size);

  const copy = async () => {
    try {
      if (Platform.OS === 'web') await navigator.clipboard.writeText(link);
      else await Share.share({ message: link });
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* the link is shown on screen to copy by hand */ }
  };
  // Opens the phone or laptop share sheet (Messages, WhatsApp, Instagram, AirDrop...). Falls back to copying.
  const canShare = Platform.OS !== 'web' || (typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  const share = async () => {
    const msg = t('people.shareMsg', { trip: d.trip.name, app: APP_NAME });
    try {
      if (Platform.OS === 'web') await navigator.share({ title: d.trip.name, text: msg, url: link });
      else await Share.share({ message: `${msg} ${link}`, url: link });
    } catch { /* closed the sheet */ }
  };
  const openInvite = () => {
    // On phones and Macs with a share sheet, one tap goes straight to it.
    if (!open && Platform.OS === 'web' && canShare) share();
    setOpen(!open);
  };
  const leave = async () => {
    if (!arm) return setArm(true);
    await api.leaveTrip();
    router.replace('/');
  };

  return (
    <View style={{ marginTop: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {d.members.map((m) => (
          <Avatar key={m.user_id} id={m.user_id} name={m.profiles?.display_name || '?'} size={34} ring={m.user_id === d.me ? c.accent : undefined} />
        ))}
        <Pressable onPress={openInvite} accessibilityRole="button"
          style={{ marginLeft: 6, minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: '#ffffff50', paddingHorizontal: 14, justifyContent: 'center' }}>
          <T variant="label" style={{ color: c.heroInk }}>+ {mode === 'solo' ? t('party.bringSomeone') : t('people.invite')}</T>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 6, borderRadius: 18, backgroundColor: '#ffffff14', paddingLeft: 12 }}
          accessibilityLabel={t('party.going')}>
          <T variant="label" style={{ color: c.heroInk }}>{t(`party.${mode}`, { n: size })}</T>
          <Pressable onPress={() => api.setPartySize(size - 1)} disabled={size <= Math.max(1, d.members.length)} accessibilityRole="button" accessibilityLabel={t('party.less')}
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: size <= Math.max(1, d.members.length) ? 0.35 : 1 }}>
            <T variant="bold" style={{ color: c.heroInk }}>−</T>
          </Pressable>
          <Pressable onPress={() => api.setPartySize(size + 1)} accessibilityRole="button" accessibilityLabel={t('party.more')}
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <T variant="bold" style={{ color: c.heroInk }}>+</T>
          </Pressable>
        </View>
      </View>
      {size > d.members.length && d.members.length > 0 && (
        <T variant="small" style={{ color: c.heroMute }}>{t('party.joined', { a: d.members.length, b: size })}</T>
      )}
      {open && (
        <View style={{ backgroundColor: '#ffffff14', borderRadius: 14, padding: 12, gap: 8 }}>
          <T variant="small" style={{ color: c.heroMute }}>{t('people.inviteHelp')}</T>
          <T variant="label" style={{ color: c.heroInk }} >{link}</T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {canShare && <Btn small title={`↗ ${t('people.share')}`} onPress={share} />}
            <Btn small kind={canShare ? 'ghost' : 'primary'} color={canShare ? c.heroInk : undefined} title={copied ? t('people.copied') : t('people.copy')} onPress={copy} />
            {!isOwner && <Btn small kind="quiet" color={c.heroInk} title={arm ? t('people.leaveSure') : t('people.leave')} onPress={leave} />}
          </View>
          <View style={{ gap: 2 }}>
            {d.members.map((m) => (
              <T key={m.user_id} variant="small" style={{ color: c.heroMute }}>
                {m.profiles?.display_name || '?'}{m.user_id === d.me ? ` (${t('people.you')})` : ''}{m.role === 'owner' ? ` · ${t('people.owner')}` : ''}
              </T>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}
