import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

import type { Leg } from './types';

/** A photo of where the trip goes, from Wikipedia's free images (no key, no cost). Credit is shown with it. */
export type TripPhoto = { uri: string; page: string };

const BAD = /(flag|coat_of_arms|escudo|bandera|seal|map|locator|location|logo|\.svg|\.png$|icon|blason|mapa)/i;
const api = (path: string) => fetch(`https://en.wikipedia.org/api/rest_v1/page/${path}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);

async function lookup(name: string, country: string | null): Promise<TripPhoto | null> {
  for (const title of [country ? `${name}, ${country}` : null, name].filter(Boolean) as string[]) {
    const t = encodeURIComponent(title.replace(/ /g, '_'));
    const sum = await api(`summary/${t}`);
    if (!sum || sum.type === 'disambiguation') continue;
    const page = sum.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${t}`;
    const lead = sum.originalimage?.source as string | undefined;
    if (lead && !BAD.test(lead) && (sum.originalimage?.width ?? 0) >= 800) return { uri: sum.thumbnail?.source?.replace(/\/\d+px-/, '/1280px-') ?? lead, page };
    // The lead image is often a map or a flag: look for the first real photo in the article.
    const media = await api(`media-list/${t}`);
    const pic = (media?.items ?? []).find((it: any) => it.type === 'image' && !BAD.test(it.title ?? '') && /\.jpe?g$/i.test(it.title ?? '') && it.srcset?.length);
    if (pic) {
      const best = pic.srcset[pic.srcset.length - 1].src as string;
      return { uri: best.startsWith('//') ? `https:${best}` : best, page };
    }
  }
  return null;
}

/** The trip's photo: the stop where you spend the most nights. Saved on the device after the first look-up. */
export function useTripPhoto(legs: Leg[]): TripPhoto | null {
  const main = [...legs].sort((a, b) => b.nights - a.nights)[0];
  const key = main ? `sendera.photo.v1.${main.name}.${main.country ?? ''}` : null;
  const [photo, setPhoto] = useState<TripPhoto | null>(null);
  useEffect(() => {
    let off = false;
    if (!key || !main) return;
    (async () => {
      const saved = await AsyncStorage.getItem(key).catch(() => null);
      if (saved) { if (!off) setPhoto(saved === 'none' ? null : JSON.parse(saved)); return; }
      const p = await lookup(main.name, main.country);
      AsyncStorage.setItem(key, p ? JSON.stringify(p) : 'none').catch(() => {});
      if (!off) setPhoto(p);
    })();
    return () => { off = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return photo;
}
