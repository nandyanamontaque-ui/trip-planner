import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Avatar, rememberPhotos } from '@/components/avatar';
import { CountryPicker, TravelStats, UsernameField } from '@/components/profile-parts';
import { Btn, Card, Field, Hero, Loading, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { loadProfile, pastTripCountries, pickAvatar, saveProfile, setVisited, type TravelProfile } from '@/lib/profile';
import { useColors } from '@/lib/theme';

const STEPS = ['you', 'home', 'been'] as const;

/** First-time setup: three short steps, every one skippable. */
export default function Setup() {
  const { t } = useTranslation();
  const c = useColors();
  const { session, ready } = useAuth();
  const uid = session?.user.id;
  const [p, setP] = useState<TravelProfile | null>(null);
  const [countries, setCountries] = useState<string[]>([]);
  const [suggest, setSuggest] = useState<string[]>([]);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [user, setUser] = useState('');
  const [userOk, setUserOk] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (ready && !session) { router.replace('/'); return; }
    if (!uid) return;
    loadProfile(uid).then((r) => { if (r) { setP(r.profile); setCountries(r.countries); setName(r.profile.display_name ?? ''); setBio(r.profile.bio ?? ''); setUser(r.profile.username ?? ''); } });
    pastTripCountries().then(setSuggest).catch(() => {});
  }, [uid, ready, session]);

  if (!p || !uid) return <Loading />;

  const finish = async () => {
    await saveProfile(uid, { onboarded: true });
    router.replace('/');
  };
  const next = async () => {
    if (step === 0) {
      if (user && (!userOk || user.length < 3)) { setErr(t('profile.userBad')); return; }
      const { error } = await saveProfile(uid, { ...(name.trim() ? { display_name: name.trim() } : {}), bio: bio.trim() || null, username: user || null });
      if (error) { setErr(t(error.code === '23505' ? 'profile.userTaken' : 'common.error')); return; }
      setErr(null);
    }
    if (step < STEPS.length - 1) setStep(step + 1); else finish();
  };
  const photo = async () => {
    const r = await pickAvatar(uid);
    if (!r) return;
    if (r.error) { setErr(t(r.error === 'tooBig' ? 'profile.photoBig' : 'common.error')); return; }
    rememberPhotos([{ id: uid, url: r.url }]);
    setP({ ...p, avatar_url: r.url! });
    saveProfile(uid, { avatar_url: r.url! });
  };
  const toggle = (code: string) => {
    const on = !countries.includes(code);
    setCountries(on ? [...countries, code] : countries.filter((k) => k !== code));
    setVisited(code, on);
  };
  const setHome = (code: string) => {
    const home = p.home_country === code ? null : code;
    setP({ ...p, home_country: home });
    saveProfile(uid, { home_country: home });
  };

  const s = STEPS[step];
  return (
    <Screen header={
      <Hero>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <T variant="label" style={{ color: c.heroMute, flex: 1 }}>{t('setup.step', { n: step + 1, total: STEPS.length })}</T>
          <Pressable onPress={finish} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 6 }}>
            <T variant="label" style={{ color: c.heroInk }}>{t('setup.skipAll')}</T>
          </Pressable>
        </View>
        <T variant="h1" style={{ color: c.heroInk, marginTop: 18 }}>{t(`setup.${s}Title`)}</T>
        <T style={{ color: c.heroMute, marginTop: 6 }}>{t(`setup.${s}Sub`)}</T>
      </Hero>
    }>
      <View style={{ gap: 14, marginTop: 20 }}>
        <Card style={{ gap: 12 }}>
          {s === 'you' && <>
            <Pressable onPress={photo} accessibilityRole="button" accessibilityLabel={t('profile.photo')} style={{ alignSelf: 'center', alignItems: 'center', gap: 6 }}>
              <Avatar id={uid} name={name || '?'} size={96} url={p.avatar_url} />
              <T variant="label" style={{ color: c.hero }}>{p.avatar_url ? t('setup.changePhoto') : t('setup.addPhoto')}</T>
            </Pressable>
            <T variant="label" style={{ color: c.mute }}>{t('settings.name')}</T>
            <Field value={name} onChangeText={setName} accessibilityLabel={t('settings.name')} maxLength={60} />
            <T variant="label" style={{ color: c.mute }}>{t('profile.username')}</T>
            <UsernameField value={user} onChange={setUser} mine={p.username} onStatus={setUserOk} />
            <T variant="label" style={{ color: c.mute }}>{t('profile.bio')}</T>
            <Field value={bio} onChangeText={setBio} placeholder={t('profile.bioPh')} accessibilityLabel={t('profile.bio')} maxLength={200} multiline />
          </>}
          {s === 'home' && <CountryPicker single value={p.home_country ? [p.home_country] : []} onToggle={setHome} />}
          {s === 'been' && <>
            <CountryPicker value={countries} onToggle={toggle} suggest={suggest} />
            {countries.length > 0 && <TravelStats countries={countries} />}
          </>}
          {err && <T variant="small" style={{ color: c.danger }}>{err}</T>}
        </Card>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          {step > 0 && <Btn kind="ghost" title={t('common.back')} onPress={() => setStep(step - 1)} />}
          <View style={{ flex: 1 }} />
          <Btn kind="quiet" title={t('setup.skip')} onPress={() => (step < STEPS.length - 1 ? setStep(step + 1) : finish())} />
          <Btn title={step < STEPS.length - 1 ? t('setup.next') : t('setup.done')} onPress={next} />
        </View>
      </View>
    </Screen>
  );
}
