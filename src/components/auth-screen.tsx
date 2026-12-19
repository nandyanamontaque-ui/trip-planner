import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Text, View } from 'react-native';

import { fonts } from '@/constants/theme';

import { Btn, Card, Field, Hero, Mark, Screen, T } from '@/components/ui';
import { LangSwitch } from '@/components/lang-switch';
import { LegalLinks } from '@/components/legal-page';
import { APP_NAME } from '@/lib/config';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';

export function AuthScreen({ note, start = 'up', onBack }: { note?: string; start?: 'in' | 'up'; onBack?: () => void } = {}) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [mode, setMode] = useState<'in' | 'up'>(start);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setMsg(null);
    if (password.length < 6) return setMsg(t('auth.short'));
    setBusy(true);
    const res = mode === 'up'
      ? await supabase.auth.signUp({ email: email.trim(), password, options: { data: { display_name: name.trim() || undefined, lang: i18n.language } } })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (res.error) return setMsg(res.error.message);
    if (mode === 'up' && !res.data.session) { setMsg(t('auth.checkEmail')); setMode('in'); }
  };

  // Google sign-in: leaves for Google, then comes back to this same page (so invite links still work).
  const google = async () => {
    setMsg(null);
    const redirectTo = Platform.OS === 'web' ? window.location.href.split('#')[0] : undefined;
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) setMsg(error.message);
  };

  return (
    <Screen header={
      <Hero>
        <View style={{ flexDirection: 'row', justifyContent: onBack ? 'space-between' : 'flex-end', alignItems: 'center' }}>
          {onBack && <Btn kind="quiet" small title={`← ${t('welcome.back')}`} color={c.heroInk} onPress={onBack} />}
          <LangSwitch />
        </View>
        <View style={{ marginTop: 36 }}><Mark size={64} /></View>
        <Text accessibilityRole="header" style={{ color: c.heroInk, fontFamily: fonts.wordmark, fontSize: 56, lineHeight: 66, marginTop: 14 }}>{APP_NAME}</Text>
        <T style={{ color: c.heroInk, marginTop: 4, marginBottom: 18, fontSize: 19, fontFamily: fonts.displayMed }}>{t('tagline')}</T>
      </Hero>
    }>
      <Card style={{ marginTop: 24, gap: 12, maxWidth: 440, width: '100%', alignSelf: 'center' }}>
        {note && <T variant="bold">{note}</T>}
        <T variant="h2">{mode === 'up' ? t('auth.signUp') : t('auth.signIn')}</T>
        {Platform.OS === 'web' && <>
          <Pressable onPress={google} accessibilityRole="button"
            style={({ pressed }) => ({ minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, opacity: pressed ? 0.8 : 1 })}>
            <T style={{ fontFamily: fonts.bodyBold, fontSize: 18, color: '#4285F4' }}>G</T>
            <T style={{ fontFamily: fonts.bodyBold, color: '#1f1f1f' }}>{t('auth.google')}</T>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
            <T variant="small" style={{ color: c.mute }}>{t('auth.or')}</T>
            <View style={{ flex: 1, height: 1, backgroundColor: c.line }} />
          </View>
        </>}
        {mode === 'up' && <Field placeholder={t('auth.name')} value={name} onChangeText={setName} autoComplete="given-name" />}
        <Field placeholder={t('auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" inputMode="email" />
        <Field placeholder={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'up' ? 'new-password' : 'current-password'} onSubmitEditing={submit} />
        {msg && <T variant="small" style={{ color: c.danger }}>{msg}</T>}
        <Btn title={mode === 'up' ? t('auth.signUp') : t('auth.signIn')} onPress={submit} disabled={busy || !email || !password} />
        <Btn kind="quiet" title={mode === 'up' ? t('auth.toSignIn') : t('auth.toSignUp')} onPress={() => { setMode(mode === 'up' ? 'in' : 'up'); setMsg(null); }} />
      </Card>
      <LegalLinks />
    </Screen>
  );
}
