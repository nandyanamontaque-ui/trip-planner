import '@/lib/i18n';
import '@/global.css';

import { Fraunces_500Medium, Fraunces_500Medium_Italic, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { FoundingPopup } from '@/components/founding-popup';
import { UpdateBanner } from '@/components/update-banner';
import { AuthProvider } from '@/lib/auth';
import { useColors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, err] = useFonts({ Fraunces_500Medium, Fraunces_500Medium_Italic, Fraunces_700Bold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  useEffect(() => { if (loaded || err) SplashScreen.hideAsync().catch(() => {}); }, [loaded, err]);
  // Keep the page behind the app in step with light or dark mode (seen when scrolling past the ends on the web).
  const bg = useColors().bg;
  useEffect(() => { if (Platform.OS === 'web') document.body.style.background = bg; }, [bg]);
  // On the web, icon-only buttons show their name on hover (from their accessibility label): "Settings", "Friends"...
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onOver = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.('[aria-label]') as HTMLElement | null;
      if (!el || el.hasAttribute('title')) return;
      const text = (el.textContent ?? '').trim();
      if (text.length <= 2) el.setAttribute('title', el.getAttribute('aria-label') ?? '');
    };
    document.addEventListener('mouseover', onOver);
    return () => document.removeEventListener('mouseover', onOver);
  }, []);
  if (!loaded && !err) return null;
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: bg }, animation: Platform.OS === 'web' ? 'none' : 'default' }} />
      <UpdateBanner />
      <FoundingPopup />
    </AuthProvider>
  );
}
