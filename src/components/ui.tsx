import type { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, MaxWidth } from '@/constants/theme';
import { useColors } from '@/lib/theme';

export function T({ children, style, variant = 'body', numberOfLines }: {
  children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number;
  variant?: 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'label' | 'bold';
}) {
  const c = useColors();
  return <Text numberOfLines={numberOfLines} style={[{ color: c.ink }, s[variant], style]}>{children}</Text>;
}

export function Btn({ title, onPress, kind = 'primary', disabled, small, style, label, color }: {
  title: string; color?: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'quiet' | 'danger';
  disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; label?: string;
}) {
  const c = useColors();
  const bg = kind === 'primary' ? c.accent : kind === 'danger' ? c.danger : 'transparent';
  const fg = color ?? (kind === 'primary' ? c.accentInk : kind === 'danger' ? '#fff' : c.ink);
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label ?? title} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [
        s.btn, small && s.btnSmall,
        { backgroundColor: bg, borderColor: kind === 'ghost' ? c.line : 'transparent', opacity: disabled ? 0.45 : pressed ? 0.75 : 1 },
        style,
      ]}>
      <Text style={[s.btnText, small && { fontSize: 14 }, { color: fg }]}>{title}</Text>
    </Pressable>
  );
}

export function IconBtn({ glyph, onPress, label, disabled }: { glyph: string; onPress: () => void; label: string; disabled?: boolean }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.icon, { borderColor: c.line, backgroundColor: c.card, opacity: disabled ? 0.3 : pressed ? 0.6 : 1 }]}>
      <Text style={{ color: c.ink, fontSize: 16, fontFamily: fonts.bodyBold }}>{glyph}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return (
    <TextInput placeholderTextColor={c.mute} {...props}
      style={[s.field, { color: c.ink, borderColor: c.line, backgroundColor: c.card }, props.style]} />
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[s.card, { backgroundColor: c.card, borderColor: c.line }, style]}>{children}</View>;
}

export function Screen({ children, header, scroll = true }: { children: ReactNode; header?: ReactNode; scroll?: boolean }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const body = <View style={[s.inner, { paddingBottom: inset.bottom + 40 }]}>{children}</View>;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{header}{body}</ScrollView> : <>{header}{body}</>}
    </View>
  );
}

export function Hero({ children }: { children: ReactNode }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: c.hero, paddingTop: inset.top + 12 }}>
      <View style={[s.inner, { paddingBottom: 22 }]}>{children}</View>
    </View>
  );
}

export function Loading() {
  const c = useColors();
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><ActivityIndicator color={c.ink} /></View>;
}

export function Segmented<K extends string>({ value, options, onChange }: { value: K; options: { key: K; label: string; icon?: string }[]; onChange: (k: K) => void }) {
  const c = useColors();
  return (
    <View style={[s.seg, { backgroundColor: c.soft }, options.length > 5 && { gap: 2, padding: 3 }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.key)}
            style={[s.segBtn, o.icon ? { paddingHorizontal: 2, paddingVertical: 6, gap: 2 } : null, on && { backgroundColor: c.hero, borderColor: c.hero }]}>
            {!!o.icon && <Text style={{ fontSize: 17, lineHeight: 21 }}>{o.icon}</Text>}
            <Text numberOfLines={1} style={{ fontFamily: on ? fonts.bodyBold : fonts.bodyMed, color: on ? c.heroInk : c.mute, fontSize: o.icon ? (options.length > 5 ? 11 : 12) : options.length > 4 ? 14 : 15 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ text, tone = 'soft', color }: { text: string; tone?: 'soft' | 'accent' | 'sage'; color?: string | null }) {
  const c = useColors();
  const bg = color ?? (tone === 'accent' ? c.accent : tone === 'sage' ? c.sage : c.soft);
  const fg = color ? '#fff' : tone === 'accent' ? c.accentInk : tone === 'sage' ? c.sageInk : c.mute;
  return <View style={[s.chip, { backgroundColor: bg, alignSelf: 'center' }]}><Text style={{ color: fg, fontSize: 13, fontFamily: fonts.bodyBold }}>{text}</Text></View>;
}

const s = StyleSheet.create({
  h1: { fontFamily: fonts.display, fontSize: 38, lineHeight: 42 },
  h2: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30 },
  h3: { fontFamily: fonts.display, fontSize: 20, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  label: { fontFamily: fonts.bodyMed, fontSize: 14, lineHeight: 20 },
  bold: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 23 },
  btn: { minHeight: 46, paddingHorizontal: 18, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  btnSmall: { minHeight: 38, paddingHorizontal: 12, borderRadius: 10 },
  btnText: { fontFamily: fonts.bodyBold, fontSize: 16 },
  icon: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  field: { minHeight: 46, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 16, fontFamily: fonts.body },
  card: { borderWidth: 1, borderRadius: 18, padding: 14 },
  inner: { width: '100%', maxWidth: MaxWidth, alignSelf: 'center', paddingHorizontal: 18 },
  seg: { flexDirection: 'row', borderRadius: 14, padding: 4, gap: 4 },
  segBtn: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
  chip: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
});
