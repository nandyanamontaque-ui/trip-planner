import { useState } from 'react';

import { fonts } from '@/constants/theme';
import { useColors } from '@/lib/theme';

/** Only a full, sensible date is passed on, so typing a year (2, 20, 202...) doesn't save year 0002 halfway. */
const sensible = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number(v.slice(0, 4)) >= 1990 && Number(v.slice(0, 4)) <= 2100;

export function DateField({ value, onChange, label, dark }: { value: string; onChange: (v: string) => void; label: string; dark?: boolean }) {
  const c = useColors();
  const [draft, setDraft] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) { setPrev(value); setDraft(value); }
  return (
    <input
      type="date" aria-label={label} value={draft}
      onChange={(e) => { const v = e.target.value; setDraft(v); if (sensible(v)) onChange(v); }}
      onBlur={() => { if (!sensible(draft)) setDraft(value); }}
      style={{
        minHeight: 44, borderRadius: 12, border: `1px solid ${dark ? '#ffffff40' : c.line}`, padding: '0 12px', fontSize: 16,
        fontFamily: fonts.body, background: dark ? 'transparent' : c.card, color: dark ? c.heroInk : c.ink, colorScheme: dark ? 'dark' : undefined,
      }}
    />
  );
}
