import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Share, View } from 'react-native';
import { router } from 'expo-router';

import { APP_NAME, WEB_URL } from '@/lib/config';
import { partyMode, partySize } from '@/lib/party';
import { useColors } from '@/lib/theme';
import { guestInUse } from '@/lib/people';
import { addFriendToTrip, myPeople, type Person } from '@/lib/friends';
import type { TripData, useTrip } from '@/lib/trip-data';

import { Avatar } from './avatar';
import { Btn, T } from './ui';
import { TabGlyph } from './tab-icons';

export function PeopleBar({ d, api }: { d: TripData; api: ReturnType<typeof useTrip> }) {
  const { t } = useTranslation();
  const c = useColors();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [arm, setArm] = useState<string | null>(null);
  useEffect(() => { if (!arm) return; const x = setTimeout(() => setArm(null), 4000); return () => clearTimeout(x); }, [arm]);
  const [requests, setRequests] = useState<{ user_id: string; display_name: string | null }[]>([]);
  const link = `${WEB_URL}/join/${d.trip.invite_code}`;
  const isOwner = d.trip.created_by === d.me;
  const size = partySize(d);
  const mode = partyMode(size);
  const joinMode = d.trip.join_mode ?? 'open';
  // Owners see who is asking to join (refreshes whenever the trip updates live).
  useEffect(() => { if (isOwner) api.joinRequests().then(setRequests); }, [isOwner, d]); // eslint-disable-line react-hooks/exhaustive-deps
  // Friends you can drop straight onto this trip.
  const [friends, setFriends] = useState<Person[] | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  useEffect(() => { if (open) myPeople().then((ps) => setFriends(ps.filter((p) => p.status === 'accepted'))); }, [open]);
  const addable = (friends ?? []).filter((f) => !d.members.some((m) => m.user_id === f.id));
  const twice = (key: string, act: () => void) => { if (arm === key) { setArm(null); act(); } else setArm(key); };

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
  const leave = () => twice('leave', async () => { await api.leaveTrip(); router.replace('/'); });
  const pill = (on: boolean, text: string, onPress: () => void, key: string) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ borderRadius: 18, minHeight: 34, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: on ? c.accent : '#ffffff14' }}>
      <T variant="label" style={{ color: on ? c.accentInk : c.heroInk }}>{text}</T>
    </Pressable>
  );

  return (
    <View style={{ marginTop: 16, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {d.members.map((m) => (
          <Pressable key={m.user_id} onPress={() => router.push(m.user_id === d.me ? '/profile' : `/u/${m.user_id}`)} accessibilityRole="link" accessibilityLabel={t('profile.see', { name: m.profiles?.display_name || '?' })}>
            <Avatar id={m.user_id} name={m.profiles?.display_name || '?'} size={34} ring={m.user_id === d.me ? c.accent : undefined} />
          </Pressable>
        ))}
        <Pressable onPress={openInvite} accessibilityRole="button"
          style={{ marginLeft: 6, minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: '#ffffff50', paddingHorizontal: 14, justifyContent: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {mode !== 'solo' && isOwner && <TabGlyph name="crew" color={c.heroInk} accent={c.accent} size={18} />}
            <T variant="label" style={{ color: c.heroInk }}>{mode === 'solo' ? `+ ${t('party.bringSomeone')}` : isOwner ? t('people.manage') : `+ ${t('people.invite')}`}</T>
          </View>
        </Pressable>
        {requests.length > 0 && !open && (
          <Pressable onPress={() => setOpen(true)} accessibilityRole="button"
            style={{ marginLeft: 6, minHeight: 36, borderRadius: 18, backgroundColor: c.accent, paddingHorizontal: 14, justifyContent: 'center' }}>
            <T variant="label" style={{ color: c.accentInk }}>{t('people.requestsBadge', { count: requests.length })}</T>
          </Pressable>
        )}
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
        <View style={{ backgroundColor: 'rgba(18, 38, 31, 0.94)', borderRadius: 14, padding: 14, gap: 10, borderWidth: 1, borderColor: '#ffffff26' }}>
          {isOwner && requests.length > 0 && (
            <View style={{ gap: 6 }}>
              <T variant="label" style={{ color: c.heroInk }}>{t('people.requestsTitle')}</T>
              {requests.map((r) => (
                <View key={r.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Avatar id={r.user_id} name={r.display_name || '?'} size={26} />
                  <T style={{ color: c.heroInk, flex: 1, minWidth: 100 }}>{r.display_name || '?'}</T>
                  <Btn small title={t('people.approve')} onPress={() => api.approveJoin(r.user_id)} />
                  <Btn small kind="quiet" color={c.heroInk} title={t('people.decline')} onPress={() => api.declineJoin(r.user_id)} />
                </View>
              ))}
            </View>
          )}
          {(isOwner || joinMode === 'open') && (
            <View style={{ gap: 6 }}>
              <T variant="label" style={{ color: c.heroMute }}>{t('friends.addToTrip')}</T>
              {friends === null ? null : addable.length === 0
                ? <T variant="small" style={{ color: c.heroMute }}>{friends.length ? t('friends.allOn') : t('friends.noneTrip')}</T>
                : addable.map((f) => (
                  <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Avatar id={f.id} name={f.display_name || f.username || '?'} size={30} url={f.avatar_url} />
                    <T variant="small" style={{ color: c.heroInk, flex: 1 }} numberOfLines={1}>{f.display_name || `@${f.username}`}</T>
                    <Btn small title={adding === f.id ? '…' : `+ ${t('friends.add')}`} disabled={adding === f.id}
                      onPress={async () => { setAdding(f.id); const { error } = await addFriendToTrip(d.trip.id, f.id); setAdding(null); if (!error) api.reload(); }} />
                  </View>
                ))}
              <Btn small kind="quiet" color={c.heroInk} style={{ alignSelf: 'flex-start' }} title={t('friends.findMore')} onPress={() => router.push('/friends')} />
            </View>
          )}
          {joinMode === 'off'
            ? <T variant="small" style={{ color: c.heroMute }}>{t('people.linkOff')}</T>
            : <>
              <T variant="small" style={{ color: c.heroMute }}>{joinMode === 'approve' ? t('people.inviteHelpApprove') : t('people.inviteHelp')}</T>
              <T variant="label" style={{ color: c.heroInk }}>{link}</T>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                {canShare && <Btn small title={`↗ ${t('people.share')}`} onPress={share} />}
                <Btn small kind={canShare ? 'ghost' : 'primary'} color={canShare ? c.heroInk : undefined} title={copied ? t('people.copied') : t('people.copy')} onPress={copy} />
              </View>
            </>}
          {isOwner && (
            <View style={{ gap: 6 }}>
              <T variant="label" style={{ color: c.heroMute }}>{t('people.whoCanJoin')}</T>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {(['open', 'approve', 'off'] as const).map((m) => pill(joinMode === m, t(`people.mode.${m}`), () => api.setJoinMode(m), m))}
              </View>
              <Btn small kind="quiet" color={c.heroInk} style={{ alignSelf: 'flex-start' }}
                title={arm === 'reset' ? t('people.resetSure') : `↻ ${t('people.reset')}`} onPress={() => twice('reset', () => api.resetInvite())} />
            </View>
          )}
          <View style={{ gap: 4 }}>
            <T variant="label" style={{ color: c.heroMute }}>{t('people.onTrip')}</T>
            {d.members.map((m) => (
              <View key={m.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}>
                <T variant="small" style={{ color: c.heroInk, flex: 1 }}>
                  {m.profiles?.display_name || '?'}{m.user_id === d.me ? ` (${t('people.you')})` : ''}{m.role === 'owner' ? ` · ${t('people.owner')}` : ''}
                </T>
                {isOwner && m.user_id !== d.me && (
                  <Btn small kind="quiet" color={c.heroInk} title={arm === m.user_id ? t('people.removeSure') : t('people.remove')}
                    onPress={() => twice(m.user_id, () => api.removeMember(m.user_id))} />
                )}
              </View>
            ))}
          </View>
          {d.guests.map((g) => (
            <View key={g.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}>
              <T variant="small" style={{ color: c.heroInk, flex: 1 }}>{g.name} · <T variant="small" style={{ color: c.heroMute }}>{t('money.notJoined')}</T></T>
              {!guestInUse(d, g.id) && (
                <Btn small kind="quiet" color={c.heroInk} title={arm === g.id ? t('people.removeSure') : t('people.remove')} onPress={() => twice(g.id, () => api.removeGuest(g.id))} />
              )}
            </View>
          ))}
          {!isOwner && <Btn small kind="quiet" color={c.heroInk} style={{ alignSelf: 'flex-start' }} title={arm === 'leave' ? t('people.leaveSure') : t('people.leave')} onPress={leave} />}
          {isOwner && d.members.length > 1 && (() => {
            const heir = d.members.find((m) => m.user_id !== d.me);
            const who = heir?.profiles?.display_name || '?';
            return (
              <View style={{ gap: 4 }}>
                <Btn small kind="quiet" color={c.heroInk} style={{ alignSelf: 'flex-start' }} title={arm === 'leave' ? t('people.leaveSure') : t('people.leaveOwner', { name: who })} onPress={leave} />
                <T variant="small" style={{ color: c.heroMute }}>{t('people.leaveOwnerHelp', { name: who })}</T>
              </View>
            );
          })()}
        </View>
      )}
    </View>
  );
}
