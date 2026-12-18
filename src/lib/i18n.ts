import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from '@/locales/en';
import es from '@/locales/es';

const KEY = 'lang';
const device = getLocales()[0]?.languageCode === 'es' ? 'es' : 'en';

i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, es: { translation: es } },
  lng: device,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

// Language is a personal setting: remembered on this device and on the person's profile.
AsyncStorage.getItem(KEY).then((v) => { if (v === 'en' || v === 'es') i18n.changeLanguage(v); }).catch(() => {});

export async function setLang(lang: 'en' | 'es') {
  await i18n.changeLanguage(lang);
  AsyncStorage.setItem(KEY, lang).catch(() => {});
}

export default i18n;
