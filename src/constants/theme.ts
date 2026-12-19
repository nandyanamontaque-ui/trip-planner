import { Platform } from 'react-native';

// Sendera "Sunset crew": butter sky, coral sun, forest ridges, cream paper, navy as the third pin.
// Swap these values to restyle the whole app.
export const palette = {
  light: {
    bg: '#faf6ee', card: '#fffdf8', ink: '#1e2a26', mute: '#5c6a63', line: '#e8dfcc',
    hero: '#2f5d4a', heroInk: '#faf6ee', heroMute: '#c3d4c8',
    accent: '#f5df8a', accentInk: '#1e2a26', sage: '#86a77f', sageInk: '#132313', soft: '#f3ecdc', danger: '#b3412e',
    sun: '#e9825f', sunInk: '#1e2a26', navy: '#16324a', ridge: '#1e2a26',
  },
  dark: {
    bg: '#121a17', card: '#1a2621', ink: '#efe8da', mute: '#a3b2aa', line: '#2a3a33',
    hero: '#1f3d31', heroInk: '#faf6ee', heroMute: '#a9c0b1',
    accent: '#f5df8a', accentInk: '#1e2a26', sage: '#93b38b', sageInk: '#0f1d0f', soft: '#20302a', danger: '#ff8a70',
    sun: '#ef8a66', sunInk: '#1e2a26', navy: '#7fa8c9', ridge: '#0c1310',
  },
};
export type Palette = typeof palette.light;

export const fonts = {
  display: 'Fraunces_700Bold',
  displayMed: 'Fraunces_500Medium',
  wordmark: 'Fraunces_500Medium_Italic',
  body: 'Inter_400Regular',
  bodyMed: 'Inter_500Medium',
  bodyBold: 'Inter_600SemiBold',
};

export const MaxWidth = 920;
export const isWeb = Platform.OS === 'web';
