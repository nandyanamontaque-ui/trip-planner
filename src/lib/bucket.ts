// Bucket list experiences ("Skydive", "Cooking class in Italy"). Countries you want to visit stay in wish_countries.
import { COUNTRIES } from './countries';
import { codeFromName } from './flags';
import { supabase } from './supabase';
import type { Leg } from './types';

export const VIBES = ['adventure', 'food', 'nature', 'culture', 'celebration', 'chill'] as const;
export type Vibe = (typeof VIBES)[number];
/** Preset tags. Custom ones are stored as 'c:<label>'. */
export const TAGS = ['adventure', 'food', 'drinks', 'nature', 'water', 'wildlife', 'culture', 'history', 'art', 'music', 'nightlife', 'celebration', 'sports', 'wellness', 'romance', 'learning', 'roadtrip', 'chill'] as const;
export const TAG_ICON: Record<string, string> = {
  adventure: '🧗', food: '🍽️', drinks: '🍹', nature: '🌿', water: '🌊', wildlife: '🦒', culture: '🏛️', history: '📜', art: '🎨',
  music: '🎶', nightlife: '🪩', celebration: '🎉', sports: '⚽', wellness: '🧘', romance: '💕', learning: '📚', roadtrip: '🚐', chill: '🌴',
};
export const VIBE_ICON = TAG_ICON as Record<Vibe, string>;
export const isCustomTag = (t: string) => t.startsWith('c:');

// Words in an experience that say exactly what it is. First match wins, so specific words come before general ones.
const EMOJI_WORDS: [RegExp, string][] = [
  [/skydiv|paracaid/, '🪂'], [/paraglid|parapente/, '🪂'], [/hot air balloon|globo aerost|balloon ride|balloon/, '🌄'], [/scuba|\bdiv(e|es|ing)\b|buce/, '🤿'], [/snorkel/, '🤿'],
  [/surf/, '🏄'], [/kayak|canoe|canoa/, '🛶'], [/sail|velero|catamaran/, '⛵'], [/raft/, '🚣'], [/swim|nadar/, '🏊'],
  [/northern lights|aurora/, '🌌'], [/stars|stargaz|milky way|estrellas/, '🌠'], [/eclipse/, '🌒'],
  [/volcan|acatenango|fuego|pacaya|santa ana|etna|vesuvi|teide|bromo|batur|cotopaxi|arenal|masaya|villarrica|kilauea/, '🌋'],
  [/fuji/, '🗻'], [/ski|snowboard/, '⛷️'], [/glacier|glaciar|iceberg/, '🧊'], [/everest|himalaya|summit|mountain|montaña/, '🏔️'],
  [/hike|hiking|trek|camino|caminata|sender/, '🥾'], [/camp|acampar/, '🏕️'], [/desert|desierto|dune|sahara/, '🏜️'], [/waterfall|cascada|catarata/, '💦'],
  [/safari|lion|león/, '🦁'], [/whale|ballena/, '🐋'], [/turtle|tortuga/, '🐢'], [/dolphin|delf[ií]n/, '🐬'], [/shark|tibur/, '🦈'], [/elephant|elefante/, '🐘'],
  [/penguin|pingü/, '🐧'], [/gorilla|monkey|mono/, '🦍'], [/horse|caball/, '🐎'], [/camel|camell/, '🐪'],
  [/mate\b|yerba/, '🧉'], [/coffee|café|cafe/, '☕'], [/wine|vino|vineyard|viñedo/, '🍷'], [/beer|cerveza|brewery/, '🍺'], [/tequila|mezcal|cocktail|cóctel/, '🍸'],
  [/pasta|cooking|cocina|cook/, '🍝'], [/sushi|ramen/, '🍣'], [/taco/, '🌮'], [/pizza/, '🍕'], [/croissant|bakery|panader/, '🥐'], [/street food|market|mercado/, '🛍️'],
  [/beach|playa|island|isla/, '🏖️'], [/temple|templo|shrine/, '⛩️'], [/pyramid|pirámide/, '🔺'], [/castle|castillo/, '🏰'], [/eiffel/, '🗼'], [/museum|museo|louvre/, '🖼️'],
  [/concert|concierto|festival/, '🎶'], [/carnival|carnaval/, '🎭'], [/dance|salsa|tango|bailar/, '💃'], [/opera|theater|teatro/, '🎭'],
  [/spa|hot spring|onsen|termal/, '♨️'], [/yoga|retreat/, '🧘'], [/train|tren/, '🚂'], [/road trip|drive|route 66/, '🚗'], [/cruise|crucero/, '🛳️'],
  [/bungee|zipline|zip line|canopy|tirolesa/, '🪢'], [/climb|escalar/, '🧗'], [/bike|cycling|bici/, '🚴'], [/marathon|run\b|maratón/, '🏃'],
  [/world cup|soccer|football|fútbol|stadium|estadio/, '⚽'], [/f1|formula 1|grand prix/, '🏎️'], [/photo|foto/, '📸'], [/language|idioma|spanish class|learn/, '📚'],
  [/wedding|boda|honeymoon|luna de miel/, '💍'], [/birthday|cumple/, '🎂'], [/new year|año nuevo/, '🎆'], [/cherry blossom|sakura/, '🌸'], [/lavender|lavanda|tulip/, '🌷'],
];

/** The emoji for an experience: from what it says ("Dive classes" -> 🤿), else its first tag, else a sparkle. */
export function emojiFor(it: { title: string; place?: string | null; tags?: string[]; vibe?: string | null }) {
  const text = fold(`${it.title} ${it.place ?? ''}`);
  for (const [re, e] of EMOJI_WORDS) if (re.test(text)) return e;
  const first = (it.tags ?? []).find((t) => TAG_ICON[t]) ?? it.vibe ?? '';
  return TAG_ICON[first] ?? '✦';
}

export type BucketItem = {
  id: string; user_id: string; title: string; place: string | null; country_code: string | null; vibe: Vibe | null; tags: string[];
  private: boolean; done: boolean; done_at: string | null; done_trip_id: string | null; created_at: string;
};
export type BucketInput = { title: string; place: string | null; tags: string[]; private: boolean };

const COLS = 'id,user_id,title,place,country_code,vibe,tags,private,done,done_at,done_trip_id,created_at';
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Other names people type for countries, and famous places that give the country away.
const ALIASES: [RegExp, string][] = [
  [/ (turkiye|turkey|turquia|cappadocia|capadocia|istanbul) /, 'tr'], [/ (usa|us|america|estados unidos|new york|hawaii|alaska|las vegas|grand canyon|yellowstone) /, 'us'],
  [/ (uk|england|inglaterra|scotland|escocia|wales|london|londres) /, 'gb'], [/ (holland|holanda|amsterdam) /, 'nl'], [/ (dubai|abu dhabi|uae) /, 'ae'],
  [/ (bali|lombok|komodo) /, 'id'], [/ (tokyo|tokio|kyoto|osaka|fuji) /, 'jp'], [/ (paris|provence|normandy|eiffel) /, 'fr'], [/ (rome|roma|florence|florencia|venice|venecia|tuscany|toscana|amalfi|sicily|sicilia) /, 'it'],
  [/ (barcelona|madrid|ibiza|seville|sevilla) /, 'es'], [/ (koh tao|koh phangan|phuket|bangkok|chiang mai) /, 'th'], [/ (machu picchu|cusco|cuzco) /, 'pe'], [/ (cancun|tulum|oaxaca|cdmx) /, 'mx'],
  [/ (patagonia|buenos aires|mendoza) /, 'ar'], [/ (santorini|mykonos|athens|atenas) /, 'gr'], [/ (marrakech|marrakesh|sahara) /, 'ma'], [/ (petra) /, 'jo'], [/ (korea|seoul|seul) /, 'kr'],
  [/ (china|beijing|shanghai) /, 'cn'], [/ (czechia|prague|praga) /, 'cz'], [/ (burma) /, 'mm'], [/ (ivory coast) /, 'ci'], [/ (lisbon|lisboa|porto) /, 'pt'],
  [/ (reykjavik) /, 'is'], [/ (cartagena|medellin|bogota) /, 'co'], [/ (galapagos) /, 'ec'], [/ (rio de janeiro|rio|sao paulo) /, 'br'], [/ (antigua guatemala|acatenango|atitlan) /, 'gt'],
];

/** Finds a country named in free text: "Italy", "Rome, Italy", "Japón". */
export function countryIn(text: string | null | undefined): string | null {
  if (!text?.trim()) return null;
  const f = ` ${fold(text).replace(/[^a-z ]/g, ' ')} `;
  for (const [re, code] of ALIASES) if (re.test(f)) return code;
  let best: { code: string; len: number } | null = null;
  for (const c of COUNTRIES) {
    for (const n of [c.en, c.es]) {
      const k = fold(n);
      if (k.length > 3 && f.includes(` ${k} `) && (!best || k.length > best.len)) best = { code: c.code, len: k.length };
    }
  }
  return best?.code ?? null;
}

export async function loadBucket(userId: string): Promise<BucketItem[]> {
  const { data } = await supabase.from('bucket_items').select(COLS).eq('user_id', userId).order('created_at');
  return (data ?? []) as BucketItem[];
}

/** Shared (not "just for me") items of several people, e.g. everyone on a trip. RLS hides private ones. */
export async function loadBucketsOf(userIds: string[]): Promise<BucketItem[]> {
  if (!userIds.length) return [];
  const { data } = await supabase.from('bucket_items').select(COLS).in('user_id', userIds).eq('done', false);
  return (data ?? []) as BucketItem[];
}

export async function addBucket(x: BucketInput) {
  const place = x.place?.trim() || null;
  return supabase.from('bucket_items').insert({
    title: x.title.trim(), place, tags: x.tags.slice(0, 8), private: x.private,
    country_code: countryIn(place) ?? countryIn(x.title),
  }).select(COLS).single();
}

export const updateBucket = (id: string, patch: Partial<Pick<BucketItem, 'done' | 'done_at' | 'done_trip_id' | 'private'>>) =>
  supabase.from('bucket_items').update(patch).eq('id', id);
export const removeBucket = (id: string) => supabase.from('bucket_items').delete().eq('id', id);

/** Country codes a trip visits. */
export const tripCountries = (legs: Pick<Leg, 'country' | 'country_code'>[]) =>
  [...new Set(legs.map((l) => l.country_code ?? (l.country ? codeFromName(l.country) : null)).filter(Boolean) as string[])];

const STOP = new Set(['want', 'some', 'take', 'with', 'from', 'into', 'have', 'like', 'once', 'that', 'this', 'class', 'trip', 'visit', 'quiero', 'para', 'una', 'unos']);
const words = (s: string) => new Set(fold(s).replace(/[^a-z ]/g, ' ').split(' ').filter((w) => w.length > 3 && !STOP.has(w)).map((w) => w.replace(/(ing|es|e|s)$/, '')));

/** Do two bucket list items describe the same dream? ("Skydive" ~ "Go skydiving in Switzerland") */
export function sameDream(a: string, b: string) {
  const A = words(a), B = words(b);
  for (const w of A) if (B.has(w)) return true;
  return false;
}
