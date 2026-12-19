// Tipping customs by country (ISO 3166-1 alpha-2, lowercase). General guidance, not rules; the wording lives in the locale files under tips.*.
export type RestTip = 'none' | 'round' | '5-10' | '10' | '10-15' | '15-20' | '18-22' | 'included' | 'asked10' | 'check';
export type TaxiTip = 'none' | 'round' | '10' | '10-15' | '15-20';
export type HotelTip = 'none' | 'small' | 'usual';
export type TipInfo = { rest: RestTip; taxi: TaxiTip; hotel: HotelTip };

const T = (rest: RestTip, taxi: TaxiTip, hotel: HotelTip): TipInfo => ({ rest, taxi, hotel });

export const TIPPING: Record<string, TipInfo> = {
  us: T('18-22', '15-20', 'usual'), ca: T('15-20', '10-15', 'usual'), pr: T('15-20', '10-15', 'usual'), bs: T('15-20', '10-15', 'usual'),
  mx: T('10-15', 'round', 'small'), jm: T('10-15', '10-15', 'small'), co: T('asked10', 'none', 'small'), cl: T('asked10', 'none', 'small'),
  gt: T('asked10', 'none', 'small'), pe: T('10', 'none', 'small'), pa: T('10', 'none', 'small'), ar: T('10', 'round', 'small'), uy: T('10', 'round', 'small'),
  bo: T('5-10', 'none', 'small'), br: T('included', 'none', 'small'), cr: T('included', 'none', 'small'), do: T('included', 'none', 'small'), ec: T('included', 'none', 'small'),
  gb: T('check', 'round', 'small'), ie: T('10-15', 'round', 'small'), fr: T('included', 'round', 'small'), es: T('round', 'round', 'small'), pt: T('5-10', 'round', 'small'),
  it: T('included', 'round', 'small'), de: T('5-10', 'round', 'small'), nl: T('5-10', 'round', 'small'), be: T('included', 'round', 'small'), ch: T('included', 'round', 'small'),
  at: T('5-10', 'round', 'small'), gr: T('5-10', 'round', 'small'), tr: T('5-10', 'round', 'small'), hr: T('10', 'round', 'small'), cz: T('10', 'round', 'small'),
  pl: T('10', 'round', 'small'), hu: T('check', 'round', 'small'), se: T('included', 'none', 'none'), no: T('included', 'none', 'none'), dk: T('included', 'none', 'none'),
  fi: T('included', 'none', 'none'), is: T('included', 'none', 'none'), ma: T('10', 'round', 'small'), eg: T('10-15', '10', 'small'), za: T('10-15', '10', 'small'),
  ke: T('10', 'round', 'small'), tz: T('10', 'round', 'small'), ae: T('10-15', 'round', 'small'), il: T('10-15', 'round', 'small'),
  jp: T('none', 'none', 'none'), kr: T('none', 'none', 'none'), cn: T('none', 'none', 'none'), hk: T('included', 'round', 'small'), tw: T('included', 'none', 'none'),
  sg: T('included', 'none', 'none'), my: T('included', 'none', 'none'), th: T('round', 'round', 'small'), vn: T('5-10', 'round', 'small'), id: T('included', 'round', 'small'),
  ph: T('included', 'round', 'small'), in: T('10', 'round', 'small'), au: T('none', 'none', 'none'), nz: T('none', 'none', 'none'),
};

export const tipFor = (cc: string | null | undefined) => (cc ? TIPPING[cc.toLowerCase()] ?? null : null);
