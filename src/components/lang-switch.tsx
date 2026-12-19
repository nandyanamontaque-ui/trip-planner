import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { fonts } from '@/constants/theme';
import { setLang } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { setThemePref, useColors, useScheme } from '@/lib/theme';

/** Sun/moon button that flips between light and dark mode. */
export function ThemeButton() {
  const { t } = useTranslation();
  const scheme = useScheme();
  const c = useColors();
  const dark = scheme === 'dark';
  return (
    <Pressable onPress={() => setThemePref(dark ? 'light' : 'dark')} accessibilityRole="button"
      accessibilityLabel={dark ? t('settings.toLight') : t('settings.toDark')}
      style={{ width: 40, minHeight: 38, borderRadius: 10, borderWidth: 1, borderColor: '#ffffff40', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 17, color: c.heroInk }}>{dark ? '☀︎' : '☾'}</Text>
    </Pressable>
  );
}

export function LangSwitch() {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const pick = (l: 'en' | 'es') => {
    setLang(l);
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) supabase.from('profiles').update({ lang: l }).eq('id', data.user.id).then(() => {});
    });
  };
  return (
    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
    <ThemeButton />
    <View accessibilityLabel={t('settings.language')} style={{ flexDirection: 'row', borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: '#ffffff40' }}>
      {(['en', 'es'] as const).map((l) => {
        const on = i18n.language === l;
        return (
          <Pressable key={l} onPress={() => pick(l)} accessibilityRole="button" accessibilityState={{ selected: on }}
            style={{ paddingHorizontal: 12, minHeight: 38, justifyContent: 'center', backgroundColor: on ? c.heroInk : 'transparent' }}>
            <Text style={{ color: on ? c.hero : c.heroInk, fontFamily: fonts.bodyBold, fontSize: 14 }}>{l.toUpperCase()}</Text>
          </Pressable>
        );
      })}
    </View>
    </View>
  );
}
