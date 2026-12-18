import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Share, View } from 'react-native';
import { router } from 'expo-router';

import { WEB_URL } from '@/lib/config';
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

  const copy = async () => {
    try {
      if (Platform.OS === 'web') await navigator.clipboard.writeText(link);
      else await Share.share({ message: link });
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* the link is shown on screen to copy by hand */ }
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
        <Pressable onPress={() => setOpen(!open)} accessibilityRole="button"
          style={{ marginLeft: 6, minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: '#ffffff50', paddingHorizontal: 14, justifyContent: 'center' }}>
          <T variant="label" style={{ color: c.heroInk }}>+ {t('people.invite')}</T>
        </Pressable>
      </View>
      {open && (
        <View style={{ backgroundColor: '#ffffff14', borderRadius: 14, padding: 12, gap: 8 }}>
          <T variant="small" style={{ color: c.heroMute }}>{t('people.inviteHelp')}</T>
          <T variant="label" style={{ color: c.heroInk }} >{link}</T>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Btn small title={copied ? t('people.copied') : Platform.OS === 'web' ? t('people.copy') : t('people.share')} onPress={copy} />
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
