import { fonts } from '@/constants/theme';
import { useColors } from '@/lib/theme';

export function DateField({ value, onChange, label, dark }: { value: string; onChange: (v: string) => void; label: string; dark?: boolean }) {
  const c = useColors();
  return (
    <input
      type="date" aria-label={label} value={value} onChange={(e) => e.target.value && onChange(e.target.value)}
      style={{
        minHeight: 44, borderRadius: 12, border: `1px solid ${dark ? '#ffffff40' : c.line}`, padding: '0 12px', fontSize: 16,
        fontFamily: fonts.body, background: dark ? 'transparent' : c.card, color: dark ? c.heroInk : c.ink, colorScheme: dark ? 'dark' : undefined,
      }}
    />
  );
}
