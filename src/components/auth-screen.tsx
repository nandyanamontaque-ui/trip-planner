import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Btn, Card, Field, Hero, Screen, T } from '@/components/ui';
import { LangSwitch } from '@/components/lang-switch';
import { APP_NAME } from '@/lib/config';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';

export function AuthScreen({ note }: { note?: string } = {}) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const [mode, setMode] = useState<'in' | 'up'>('up');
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

  return (
    <Screen header={
      <Hero>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}><LangSwitch /></View>
        <T variant="h1" style={{ color: c.heroInk, marginTop: 40, fontSize: 52, lineHeight: 56 }}>{APP_NAME}</T>
        <T style={{ color: c.heroMute, marginTop: 8, marginBottom: 30 }}>{t('tagline')}</T>
      </Hero>
    }>
      <Card style={{ marginTop: 24, gap: 12, maxWidth: 440, width: '100%', alignSelf: 'center' }}>
        {note && <T variant="bold">{note}</T>}
        <T variant="h2">{mode === 'up' ? t('auth.signUp') : t('auth.signIn')}</T>
        {mode === 'up' && <Field placeholder={t('auth.name')} value={name} onChangeText={setName} autoComplete="given-name" />}
        <Field placeholder={t('auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" inputMode="email" />
        <Field placeholder={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'up' ? 'new-password' : 'current-password'} onSubmitEditing={submit} />
        {msg && <T variant="small" style={{ color: c.danger }}>{msg}</T>}
        <Btn title={mode === 'up' ? t('auth.signUp') : t('auth.signIn')} onPress={submit} disabled={busy || !email || !password} />
        <Btn kind="quiet" title={mode === 'up' ? t('auth.toSignIn') : t('auth.toSignUp')} onPress={() => { setMode(mode === 'up' ? 'in' : 'up'); setMsg(null); }} />
      </Card>
    </Screen>
  );
}
