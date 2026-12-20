import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, Platform, Pressable, View } from 'react-native';

import { PremiumCard, PremiumLink } from '@/components/premium';
import { Btn, Card, Field, Hero, Loading, Screen, T } from '@/components/ui';
import { fonts } from '@/constants/theme';
import { getAllowance, type Allowance } from '@/lib/brainstorm';
import { FOUNDING, PORTAL_URL, SUPPORT_EMAIL, TIP_URL } from '@/lib/config';
import { claimPurchases } from '@/lib/plan';
import { canFound, canSupport } from '@/components/legal-page';
import { setLang } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { setThemePref, useColors, useThemePref } from '@/lib/theme';
import { DocsManager } from '@/components/travel-docs';
import { RemindersCard } from '@/components/reminders-card';
import { useWebTitle } from '@/lib/web-title';

type Profile = { display_name: string | null; pay_venmo: string | null; pay_cashapp: string | null; pay_paypal: string | null; pay_zelle: string | null; pay_applecash?: string | null; pay_cash: boolean | null };

export default function Settings() {
  const { t, i18n } = useTranslation();
  useWebTitle(t('settings.title'));
  const c = useColors();
  const themePref = useThemePref();
  const [uid, setUid] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [p, setP] = useState<Profile | null>(null);
  const [allow, setAllow] = useState<Allowance | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [del, setDel] = useState<'idle' | 'ask' | 'busy' | 'err'>('idle');
  const [typed, setTyped] = useState('');
  const [founder, setFounder] = useState(false);
  // Stripe sends people back here with ?paid=1 after checkout. The webhook can take a few seconds.
  const paid = useLocalSearchParams<{ paid?: string }>().paid === '1';

  const mail = (subject: string, body: string) => {
    const q = [subject && `subject=${encodeURIComponent(subject)}`, body && `body=${encodeURIComponent(body)}`].filter(Boolean).join('&');
    Linking.openURL(`mailto:${SUPPORT_EMAIL}${q ? `?${q}` : ''}`);
  };

  useEffect(() => {
    (async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) { router.replace('/'); return; }
      setUid(data.user.id); setEmail(data.user.email ?? '');
      const r = await supabase.from('profiles').select('display_name,pay_venmo,pay_cashapp,pay_paypal,pay_zelle,pay_applecash,pay_cash').eq('id', data.user.id).maybeSingle();
      setP((r.data as Profile) ?? { display_name: '', pay_venmo: null, pay_cashapp: null, pay_paypal: null, pay_zelle: null, pay_cash: false });
      await claimPurchases().catch(() => 0);
      setAllow(await getAllowance());
      const f = await supabase.from('entitlements').select('founder').maybeSingle();
      setFounder(!!(f.data as { founder?: boolean } | null)?.founder);
    })();
  }, []);

  useEffect(() => {
    if (!paid || (allow && allow.plan !== 'free')) return;
    let tries = 0;
    const timer = setInterval(async () => {
      tries += 1;
      const a = await getAllowance();
      if (a) setAllow(a);
      if ((a && a.plan !== 'free') || tries >= 12) clearInterval(timer);
    }, 3000);
    return () => clearInterval(timer);
  }, [paid, allow?.plan]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (key: string, patch: Partial<Profile>) => {
    if (!uid) return;
    const r = await supabase.from('profiles').update(patch).eq('id', uid);
    setSaved(r.error ? `!${key}` : key);
    setTimeout(() => setSaved((s) => (s === key || s === `!${key}` ? null : s)), 2500);
  };
  const pickLang = (l: 'en' | 'es') => { setLang(l); if (uid) supabase.from('profiles').update({ lang: l }).eq('id', uid).then(() => {}); };
  const savedText = (key: string) => saved === key ? `✓ ${t('money.saved')}` : saved === `!${key}` ? t('common.error') : t('common.save');

  const section = (title: string, children: React.ReactNode, sub?: string) => (
    <Card style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <T variant="h3">{title}</T>
        {sub && <T variant="small" style={{ color: c.mute }}>{sub}</T>}
      </View>
      {children}
    </Card>
  );
  const label = (s: string) => <T variant="label" style={{ color: c.mute }}>{s}</T>;

  return (
    <Screen header={
      <Hero>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="link" style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
          <T variant="label" style={{ color: c.heroInk }}>← {t('common.back')}</T>
        </Pressable>
        <T variant="h1" style={{ color: c.heroInk, marginTop: 18 }}>{t('settings.title')}</T>
        {email ? <T variant="small" style={{ color: c.heroMute, marginTop: 4 }}>{t('settings.signedInAs', { e: email })}</T> : null}
      </Hero>
    }>
      {!p ? <Loading /> : (
        <View style={{ gap: 14, marginTop: 20 }}>
          <Pressable onPress={() => router.push('/profile')} accessibilityRole="link">
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.soft }}>
              <T style={{ fontSize: 26 }}>🌍</T>
              <View style={{ flex: 1 }}>
                <T variant="bold">{t('profile.title')}</T>
                <T variant="small" style={{ color: c.mute }}>{t('profile.settingsSub')}</T>
              </View>
              <T variant="bold" style={{ color: c.hero }}>›</T>
            </Card>
          </Pressable>
          {section(t('settings.profile'), <>
            {label(t('settings.name'))}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Field value={p.display_name ?? ''} onChangeText={(v) => setP({ ...p, display_name: v })} accessibilityLabel={t('settings.name')} style={{ flex: 1, minWidth: 0, width: 10 }} />
              <Btn title={savedText('name')} disabled={!p.display_name?.trim()} onPress={() => save('name', { display_name: p.display_name!.trim() })} />
            </View>
          </>, t('settings.profileSub'))}

          {section(t('settings.language'), (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {([['en', 'English'], ['es', 'Español']] as const).map(([k, name]) => {
                const on = i18n.language === k;
                return (
                  <Pressable key={k} onPress={() => pickLang(k)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}
                    style={{ flex: 1, borderRadius: 14, borderWidth: 2, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.soft : c.card, padding: 12, minHeight: 48, justifyContent: 'center' }}>
                    <T variant="bold" style={{ color: on ? c.hero : c.ink }}>{on ? '✓ ' : ''}{name}</T>
                  </Pressable>
                );
              })}
            </View>
          ), t('settings.languageSub'))}

          {section(t('settings.look'), (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {([['system', t('settings.lookAuto')], ['light', t('settings.lookLight')], ['dark', t('settings.lookDark')]] as const).map(([k, name]) => {
                const on = themePref === k;
                return (
                  <Pressable key={k} onPress={() => setThemePref(k)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}
                    style={{ flex: 1, borderRadius: 14, borderWidth: 2, borderColor: on ? c.hero : c.line, backgroundColor: on ? c.soft : c.card, padding: 12, minHeight: 48, justifyContent: 'center' }}>
                    <T variant="bold" style={{ color: on ? c.hero : c.ink }}>{on ? '✓ ' : ''}{name}</T>
                  </Pressable>
                );
              })}
            </View>
          ), t('settings.lookSub'))}

          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 }}>
              <T variant="h3" style={{ marginRight: 'auto' }}>{t('settings.plan')}</T>
              <View style={{ borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: allow && allow.plan !== 'free' ? c.accent : c.soft }}>
                <T variant="small" style={{ fontFamily: fonts.bodyBold, color: allow && allow.plan !== 'free' ? c.accentInk : c.ink }}>
                  {allow?.plan === 'plus' ? 'Premium Plus' : allow?.plan === 'premium' ? 'Premium' : t('settings.freePlan')}
                </T>
              </View>
            </View>
            {allow && (
              <T variant="small" style={{ color: c.mute, paddingHorizontal: 4 }}>
                {allow.plan !== 'free' ? t('settings.aiPremium', { n: allow.left, of: allow.limit }) : t('settings.aiFree', { n: allow.left, of: allow.limit })}
              </T>
            )}
            {founder && (
              <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#f5df8a', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                <T variant="bold" style={{ color: '#16324a' }}>{'★ ' + t('support.badge')}</T>
              </View>
            )}
            {paid && (
              <View style={{ backgroundColor: c.accent, borderRadius: 16, padding: 14, gap: 2 }}>
                <T variant="bold" style={{ color: c.accentInk }}>🎉 {t('support.thanks')}</T>
                <T variant="small" style={{ color: c.accentInk }}>{allow && allow.plan !== 'free' ? t('support.thanksOn') : t('support.thanksWait')}</T>
              </View>
            )}
            <PremiumCard isPremium={!!allow && allow.plan !== 'free'} />
            {!!PORTAL_URL && Platform.OS === 'web' && !!allow && allow.plan !== 'free' && (
              <Btn kind="ghost" title={t('support.manage')} onPress={() => Linking.openURL(email ? `${PORTAL_URL}?prefilled_email=${encodeURIComponent(email)}` : PORTAL_URL)} style={{ alignSelf: 'flex-start' }} />
            )}
            <PremiumLink />
          </View>

          {section(t('docs.title'), <DocsManager />, t('docs.sub'))}
          {uid && section(t('push.title'), <RemindersCard uid={uid} />)}

          {section(t('money.handlesTitle'), <>
            {([['pay_venmo', 'Venmo', '@your-name'], ['pay_cashapp', 'Cash App', '$yourtag'], ['pay_zelle', 'Zelle', t('money.zellePh')], ['pay_paypal', 'PayPal', 'paypal.me/yourname'], ['pay_applecash', 'Apple Cash', t('money.applePh')]] as const).map(([k, name, ph]) => (
              <View key={k} style={{ gap: 4 }}>
                {label(name)}
                <Field value={p[k] ?? ''} onChangeText={(v) => setP({ ...p, [k]: v })} placeholder={ph} autoCapitalize="none" accessibilityLabel={name} />
              </View>
            ))}
            <Pressable onPress={() => setP({ ...p, pay_cash: !p.pay_cash })} accessibilityRole="checkbox" accessibilityState={{ checked: !!p.pay_cash }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 }}>
              <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: p.pay_cash ? c.hero : c.line, backgroundColor: p.pay_cash ? c.hero : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {p.pay_cash && <T variant="label" style={{ color: c.heroInk }}>✓</T>}
              </View>
              <T>💵 {t('money.cashOk')}</T>
            </Pressable>
            <Btn title={savedText('pay')} style={{ alignSelf: 'flex-start' }} onPress={() => {
              const v = (s: string | null) => (s ?? '').trim().replace(/^https?:\/\/(www\.)?paypal\.me\//i, '').replace(/^paypal\.me\//i, '') || null;
              save('pay', { pay_venmo: v(p.pay_venmo), pay_cashapp: v(p.pay_cashapp), pay_zelle: v(p.pay_zelle), pay_paypal: v(p.pay_paypal), pay_applecash: v(p.pay_applecash ?? null), pay_cash: !!p.pay_cash });
            }} />
          </>, t('money.handlesHelp'))}

          {section(t('settings.help'), <>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              <Btn kind="ghost" title={t('settings.contact')} onPress={() => mail(t('settings.contactSubject'), '')} />
              <Btn kind="ghost" title={t('settings.bug')} onPress={() => mail(t('settings.bugSubject'), t('settings.bugBody', { p: Platform.OS, id: (uid ?? '').slice(0, 8) }))} />
            </View>
            <Pressable onPress={() => mail('', '')} accessibilityRole="link">
              <T variant="small" style={{ color: c.mute }}>{t('settings.emailUs')} <T variant="small" style={{ color: c.ink, textDecorationLine: 'underline' }}>{SUPPORT_EMAIL}</T></T>
            </Pressable>
          </>, t('settings.helpSub'))}

          {(canSupport() || canFound()) && section(t('support.tipT'), <>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {canSupport() && <Btn kind="ghost" title={'☕ ' + t('support.tipGo')} onPress={() => Linking.openURL(TIP_URL)} />}
              {canFound() && <Btn kind="ghost" title={t('support.foundGo', { price: FOUNDING.price })} onPress={() => router.push('/founding')} />}
            </View>
          </>, t('support.tipB'))}

          {email.toLowerCase() === 'nandyanamontaque@gmail.com' && section(t('admin.title'), <>
            <Btn kind="ghost" title={t('admin.open')} style={{ alignSelf: 'flex-start' }} onPress={() => router.push('/admin')} />
          </>, t('admin.settingsSub'))}

          {section(t('settings.account'), <>
            <Btn kind="ghost" title={t('trips.signOut')} style={{ alignSelf: 'flex-start' }} onPress={async () => { await supabase.auth.signOut(); router.replace('/'); }} />
            <View style={{ height: 1, backgroundColor: c.line, marginVertical: 4 }} />
            {del === 'idle' ? (
              <Btn kind="quiet" title={t('settings.delete')} color={c.danger} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} onPress={() => setDel('ask')} />
            ) : (
              <View style={{ gap: 8, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: c.danger }}>
                <T variant="bold" style={{ color: c.danger }}>{t('settings.deleteTitle')}</T>
                <T variant="small">{t('settings.deleteWhat')}</T>
                <T variant="label" style={{ color: c.mute }}>{t('settings.deleteType')}</T>
                <Field value={typed} onChangeText={setTyped} autoCapitalize="characters" accessibilityLabel={t('settings.deleteType')} placeholder="DELETE" />
                {del === 'err' && <T variant="small" style={{ color: c.danger }}>{t('common.error')}</T>}
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <Btn kind="danger" title={del === 'busy' ? t('common.loading') : t('settings.deleteGo')} disabled={typed.trim().toUpperCase() !== 'DELETE' || del === 'busy'} onPress={async () => {
                    setDel('busy');
                    const r = await supabase.rpc('delete_my_account');
                    if (r.error) { setDel('err'); return; }
                    await supabase.auth.signOut();
                    router.replace('/');
                  }} />
                  <Btn kind="ghost" title={t('common.cancel')} onPress={() => { setDel('idle'); setTyped(''); }} />
                </View>
              </View>
            )}
          </>)}

          <View style={{ flexDirection: 'row', gap: 16, justifyContent: 'center', paddingVertical: 6 }}>
            <Pressable onPress={() => router.push('/privacy')} accessibilityRole="link"><T variant="small" style={{ color: c.mute, textDecorationLine: 'underline' }}>{t('settings.privacy')}</T></Pressable>
            <Pressable onPress={() => router.push('/terms')} accessibilityRole="link"><T variant="small" style={{ color: c.mute, textDecorationLine: 'underline' }}>{t('settings.terms')}</T></Pressable>
          </View>
        </View>
      )}
    </Screen>
  );
}
