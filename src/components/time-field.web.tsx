import { fonts } from '@/constants/theme';
import { useColors } from '@/lib/theme';

export function TimeField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const c = useColors();
  return (
    <input
      type="time" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
      style={{ minHeight: 44, borderRadius: 12, border: `1px solid ${c.line}`, padding: '0 10px', fontSize: 16, fontFamily: fonts.body, background: c.card, color: c.ink }}
    />
  );
}
