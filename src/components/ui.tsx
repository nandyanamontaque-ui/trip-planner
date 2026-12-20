import type { ReactNode } from 'react';
import {
  ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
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

export function Screen({ children, header, footer, scroll = true }: { children: ReactNode; header?: ReactNode; footer?: ReactNode; scroll?: boolean }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const body = <View role="main" style={[s.inner, { paddingBottom: inset.bottom + (footer ? 104 : 40) }]}>{children}</View>;
  const head = header ? <View role="banner">{header}</View> : null;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled">{head}{body}</ScrollView> : <>{head}{body}</>}
      {!!footer && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 12, paddingTop: 8, paddingBottom: inset.bottom + 8, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.line }}>
          <View style={{ width: '100%', maxWidth: MaxWidth, alignSelf: 'center' }}>{footer}</View>
        </View>
      )}
    </View>
  );
}

/** The Sendera icon ("Crew first"): butter sky, forest ridges, a dotted trail up to three friends' pins. */
const PIN = 'M0 -24C13 -24 22 -15 22 -3C22 11 0 28 0 28C0 28 -22 11 -22 -3C-22 -15 -13 -24 0 -24Z';
export function Mark({ size = 32 }: { size?: number }) {
  const pin = (fill: string, tf: string) => (
    <G transform={tf}>
      <Path d={PIN} fill={fill} stroke="#f5df8a" strokeWidth={5} />
      <Circle cx={0} cy={-4} r={7} fill="#f5df8a" />
    </G>
  );
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs><ClipPath id="sendera-tile"><Rect width={100} height={100} rx={22} /></ClipPath></Defs>
      <G clipPath="url(#sendera-tile)">
        <Rect width={100} height={100} fill="#f5df8a" />
        <Path d="M0 82L28 66L50 78L76 60L100 76V100H0Z" fill="#2f5d4a" />
        <Path d="M0 93L40 86L100 95V100H0Z" fill="#1e2a26" />
        <Path d="M22 97C30 88 46 88 50 78C54 70 50 64 50 58" fill="none" stroke="#f5df8a" strokeWidth={5.5} strokeLinecap="round" strokeDasharray="0.5 9.5" />
        {pin('#e9825f', 'translate(30 37) scale(.62)')}
        {pin('#86a77f', 'translate(70 37) scale(.62)')}
        {pin('#16324a', 'translate(50 31) scale(.8)')}
      </G>
    </Svg>
  );
}

export function Wordmark({ size = 26, color }: { size?: number; color?: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="header" accessibilityLabel="Sendera">
      <Mark size={size + 8} />
      <Text style={{ fontFamily: fonts.wordmark, fontSize: size, lineHeight: size * 1.25, color: color ?? c.ink }}>Sendera</Text>
    </View>
  );
}

/** The brand moment: a forest-green sky with the coral sun, and ridges that fall into the page. */
export function Hero({ children, ridge = true, photo, credit }: { children: ReactNode; ridge?: boolean; photo?: string | null; credit?: ReactNode }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  return (
    <View style={{ backgroundColor: c.hero, paddingTop: inset.top + 12, overflow: 'hidden' }}>
      {photo ? (
        <>
          {/* The destination photo, darkened in the hero color so text stays readable. */}
          <Image source={{ uri: photo }} resizeMode="cover" accessible={false} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: c.hero, opacity: 0.62 }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%', experimental_backgroundImage: `linear-gradient(to bottom, transparent, ${c.hero})` } as any} />
        </>
      ) : (
        <View pointerEvents="none" style={{ position: 'absolute', right: -70, top: inset.top - 110, width: 200, height: 200, borderRadius: 100, backgroundColor: c.sun, opacity: 0.85 }} />
      )}
      <View style={[s.inner, { paddingBottom: ridge ? 8 : 22 }]}>{children}</View>
      
      {ridge && (
        <Svg width="100%" height={46} viewBox="0 0 400 46" preserveAspectRatio="none" style={{ marginBottom: -1 }}>
          <Path d="M0 30 L48 14 L92 26 L150 6 L210 24 L262 12 L318 28 L362 16 L400 24 L400 46 L0 46 Z" fill={c.sage} opacity={0.55} />
          <Path d="M0 38 L60 24 L118 36 L186 18 L246 34 L300 26 L352 36 L400 30 L400 46 L0 46 Z" fill={c.bg} />
          <Circle cx={186} cy={18} r={3.5} fill={c.accent} />
          <Circle cx={174} cy={23} r={1.6} fill={c.accent} opacity={0.8} />
          <Circle cx={162} cy={27} r={1.6} fill={c.accent} opacity={0.6} />
          <Circle cx={150} cy={30} r={1.6} fill={c.accent} opacity={0.4} />
        </Svg>
      )}
      {credit && <View style={{ position: 'absolute', right: 12, bottom: 2 }}>{credit}</View>}
    </View>
  );
}

export function Loading() {
  const c = useColors();
  const bar = (width: `${number}%`, height: number, color = c.soft) => (
    <View style={{ width, height, borderRadius: height / 2, backgroundColor: color }} />
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} accessibilityRole="progressbar">
      <View style={[s.inner, { paddingTop: 28, gap: 16 }]}>
        <View style={{ height: 190, borderRadius: 24, backgroundColor: c.hero, padding: 22, justifyContent: 'flex-end', gap: 12 }}>
          {bar('62%', 34, c.heroMute)}
          {bar('42%', 18, c.heroMute)}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {bar('15%', 42)}{bar('15%', 42)}{bar('15%', 42)}{bar('15%', 42)}{bar('15%', 42)}{bar('15%', 42)}
        </View>
        {[0, 1, 2].map((k) => (
          <View key={k} style={{ borderRadius: 18, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, padding: 16, gap: 10 }}>
            {bar(k === 1 ? '48%' : '68%', 20)}
            {bar('88%', 14)}
            {bar('56%', 14)}
          </View>
        ))}
        <ActivityIndicator color={c.ink} style={{ marginTop: 4 }} />
      </View>
    </View>
  );
}

export function Segmented<K extends string>({ value, options, onChange }: { value: K; options: { key: K; label: string; icon?: string | ((on: boolean) => ReactNode) }[]; onChange: (k: K) => void }) {
  const c = useColors();
  return (
    <View style={[s.seg, { backgroundColor: c.soft }, options.length > 5 && { gap: 2, padding: 3 }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.key)}
            style={[s.segBtn, o.icon ? { paddingHorizontal: 2, paddingVertical: 6, gap: 2 } : null, on && { backgroundColor: c.hero, borderColor: c.hero }]}>
            {typeof o.icon === 'function' ? o.icon(on) : !!o.icon && <Text style={{ fontSize: 17, lineHeight: 21 }}>{o.icon}</Text>}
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
