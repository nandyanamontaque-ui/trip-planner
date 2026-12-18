import { Text, View } from 'react-native';

import { fonts } from '@/constants/theme';

const COLORS = ['#f2b38f', '#9fd0e4', '#c5b4f2', '#f5d470', '#a9dfb9', '#f4a3c0', '#ffc59e', '#b9d7a8'];

export function colorFor(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function Avatar({ id, name, size = 32, ring }: { id: string; name: string; size?: number; ring?: string }) {
  return (
    <View accessibilityLabel={name} style={{
      width: size, height: size, borderRadius: size / 2, backgroundColor: colorFor(id), alignItems: 'center', justifyContent: 'center',
      borderWidth: ring ? 2 : 0, borderColor: ring,
    }}>
      <Text style={{ fontFamily: fonts.bodyBold, fontSize: size * 0.4, color: '#14232b' }}>{initials(name)}</Text>
    </View>
  );
}
