import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, View } from 'react-native';

import { T } from '@/components/ui';
import { fonts } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/lib/theme';

/** Continue with Google (web and phone) and Sign in with Apple (iPhone), above the email form. */
export function SocialSignIn({ onError }: { onError: (msg: string) => void }) {
  const { t } = useTranslation();
  const c = useColors();

  // Google: on the web it leaves for Google and comes back to this same page (so invite links still work).
  // In the app it opens a secure browser sheet and comes back through the sendera:// link.
  const google = async () => {
    if (Platform.OS === 'web') {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.href.split('#')[0] } });
      if (error) onError(error.message);
      return;
    }
    const redirectTo = Linking.createURL('auth');
    const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
    if (error || !data.url) return onError(error?.message ?? t('common.error'));
    const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (res.type !== 'success') return;
    const params = new URLSearchParams(res.url.split('#')[1] ?? res.url.split('?')[1] ?? '');
    const access_token = params.get('access_token'), refresh_token = params.get('refresh_token');
    if (!access_token || !refresh_token) return onError(params.get('error_description') ?? t('common.error'));
    const { error: e2 } = await supabase.auth.setSession({ access_token, refresh_token });
    if (e2) onError(e2.message);
  };

  // Apple: required by the App Store when an app offers Google sign-in. Uses Apple's own sheet, no password.
  const apple = async () => {
    try {
      const cred = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
      });
      if (!cred.identityToken) return onError(t('common.error'));
      const { error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: cred.identityToken });
      if (error) return onError(error.message);
      // Apple only shares the name the first time, so save it right away.
      const name = [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' ');
      if (name) await supabase.auth.updateUser({ data: { display_name: name } });
    } catch (e: any) {
      if (e?.code !== 'ERR_REQUEST_CANCELED') onError(e?.message ?? t('common.error'));
    }
  };

  return (
    <View style={{ gap: 10 }}>
      {Platform.OS === 'ios' && (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={12}
          style={{ height: 48 }}
          onPress={apple}
        />
      )}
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
    </View>
  );
}
