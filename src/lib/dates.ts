// Dates are stored as 'YYYY-MM-DD' and handled in local time (never UTC) so
// a trip starting Mar 13 never shows as Mar 12.
export function parseDay(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
export function toDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function today(): string {
  return toDay(new Date());
}
export function fmtDate(d: Date, lang: string, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat(lang === 'es' ? 'es' : 'en-US', opts).format(d);
}
export function isValidDay(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseDay(s);
  return toDay(d) === s;
}

/** Start/end date of each stop, following the stop order. A stop starts the day the previous one ends. */
export function legRanges(start: string, nights: number[]): { start: Date; end: Date; firstDay: number }[] {
  let d = parseDay(start);
  let day = 0;
  return nights.map((n) => {
    const r = { start: d, end: addDays(d, n), firstDay: day };
    d = addDays(d, n);
    day += n;
    return r;
  });
}

/** Whole nights between two 'YYYY-MM-DD' days. */
export function nightsBetween(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000);
}
