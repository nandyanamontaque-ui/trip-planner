import { Platform } from 'react-native';

// Working palette: "Harbor butter" (deep blue, cream, sage, butter yellow).
// Swap these values to restyle the whole app.
export const palette = {
  light: {
    bg: '#f6efe2', card: '#fffaf1', ink: '#16283a', mute: '#5d6b74', line: '#e5dccb',
    hero: '#16324a', heroInk: '#f6efe2', heroMute: '#bccbd6',
    accent: '#f1d77a', accentInk: '#1b2a1c', sage: '#86a77f', sageInk: '#132313', soft: '#efe6d3', danger: '#b3412e',
  },
  dark: {
    bg: '#0f1b26', card: '#172634', ink: '#efe8da', mute: '#9fb0bc', line: '#26394a',
    hero: '#0b1620', heroInk: '#f6efe2', heroMute: '#9fb3c2',
    accent: '#f1d77a', accentInk: '#1b2a1c', sage: '#93b38b', sageInk: '#0f1d0f', soft: '#1d3040', danger: '#ff8a70',
  },
};
export type Palette = typeof palette.light;

export const fonts = {
  display: 'Fraunces_700Bold',
  displayMed: 'Fraunces_500Medium',
  body: 'Inter_400Regular',
  bodyMed: 'Inter_500Medium',
  bodyBold: 'Inter_600SemiBold',
};

export const MaxWidth = 920;
export const isWeb = Platform.OS === 'web';
