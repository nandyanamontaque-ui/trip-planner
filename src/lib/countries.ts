import { COUNTRY_ROWS, type ContinentKey } from './countries-data';

export type { ContinentKey };
export type Country = { code: string; en: string; es: string; cont: ContinentKey; lat: number; lon: number };

export const COUNTRIES: Country[] = COUNTRY_ROWS.map(([code, en, es, cont, lat, lon]) => ({ code, en, es, cont, lat, lon }));
const BY_CODE = new Map(COUNTRIES.map((c) => [c.code, c]));

export const countryOf = (code: string | null | undefined) => (code ? BY_CODE.get(code.toLowerCase()) : undefined);
export const countryName = (code: string | null | undefined, lang: string) => {
  const c = countryOf(code);
  return c ? (lang.startsWith('es') ? c.es : c.en) : (code ?? '').toUpperCase();
};

/** In the order a traveler from the Americas reads them. Caribbean islands count as North America. */
export const CONTINENTS: ContinentKey[] = ['na', 'ca', 'sa', 'eu', 'af', 'as', 'oc', 'an'];
export const CONTINENT_TOTAL: Record<ContinentKey, number> = COUNTRIES.reduce(
  (acc, c) => ({ ...acc, [c.cont]: (acc[c.cont] ?? 0) + 1 }),
  {} as Record<ContinentKey, number>,
);

/** "Percent of the world" counts against the 195 countries most lists use (UN members plus 2 observers). */
export const WORLD_COUNT = 195;
export const worldPct = (n: number) => Math.min(100, Math.round((n / WORLD_COUNT) * 100));

export function continentStats(codes: string[]) {
  const count = Object.fromEntries(CONTINENTS.map((k) => [k, 0])) as Record<ContinentKey, number>;
  for (const code of codes) { const c = countryOf(code); if (c) count[c.cont] += 1; }
  return CONTINENTS.map((k) => ({ key: k, n: count[k], total: CONTINENT_TOTAL[k] ?? 0, pct: CONTINENT_TOTAL[k] ? Math.round((count[k] / CONTINENT_TOTAL[k]) * 100) : 0 }));
}

/** Case- and accent-insensitive search across both languages. */
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function searchCountries(q: string) {
  const f = fold(q.trim());
  if (!f) return COUNTRIES;
  return COUNTRIES.filter((c) => fold(c.en).includes(f) || fold(c.es).includes(f) || c.code === f);
}
