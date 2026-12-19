import type { Leg } from './types';

/** Turns a two-letter country code (like "co") into its flag emoji (🇨🇴). */
export function flagFor(code: string | null | undefined): string {
  if (!code || !/^[a-z]{2}$/i.test(code)) return '';
  const base = 0x1f1e6 - 65;
  return String.fromCodePoint(...code.toUpperCase().split('').map((ch) => base + ch.charCodeAt(0)));
}

// Older stops only saved the country name. Work the code out from the name (English or Spanish).
let byName: Map<string, string> | null = null;
export function codeFromName(name: string): string | null {
  if (!byName) {
    byName = new Map();
    try {
      const names = ['en', 'es'].map((l) => new Intl.DisplayNames([l], { type: 'region' }));
      for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
        const code = String.fromCharCode(a, b);
        for (const dn of names) {
          const n = dn.of(code);
          if (n && n !== code) byName.set(n.toLowerCase(), code.toLowerCase());
        }
      }
    } catch { /* Intl.DisplayNames missing: no flags for old stops */ }
  }
  return byName.get(name.trim().toLowerCase()) ?? null;
}

export function legFlag(leg: Pick<Leg, 'country' | 'country_code'>): string {
  return flagFor(leg.country_code ?? (leg.country ? codeFromName(leg.country) : null));
}
