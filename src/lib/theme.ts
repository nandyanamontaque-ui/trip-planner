import { useColorScheme } from 'react-native';

import { palette } from '@/constants/theme';

export function useColors() {
  return palette[useColorScheme() === 'dark' ? 'dark' : 'light'];
}
