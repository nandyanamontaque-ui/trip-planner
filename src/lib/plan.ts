import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { useAuth } from './auth';
import { PAY_LINKS } from './config';
import { supabase } from './supabase';

export type Plan = 'free' | 'premium' | 'plus';
export type PayKey = keyof typeof PAY_LINKS;

/** The plan that applies to me right now (inside a trip, a Trip Pass or a Plus owner can unlock Premium). */
export async function getPlan(tripId?: string): Promise<Plan | null> {
  const { data, error } = await supabase.rpc('my_plan', tripId ? { p_trip: tripId } : {});
  if (error) return null;
  return data === 'plus' || data === 'premium' ? data : 'free';
}

/** Apply payments made with my email before my account could be matched. Safe to call often. */
export async function claimPurchases() {
  const { data } = await supabase.rpc('claim_purchases');
  return (data as number | null) ?? 0;
}

/** Card payments live on the website. Apple and Google require their own payments inside the apps. */
export const canPay = (k: PayKey) => !!PAY_LINKS[k] && Platform.OS === 'web';
export const anyPay = () => (Object.keys(PAY_LINKS) as PayKey[]).some(canPay);

/** A Payment Link that tells Stripe (and our webhook) which account, and trip, the payment is for. */
export function payUrl(base: string, user: { id: string; email?: string | null } | null, tripId?: string) {
  if (!user) return base;
  const q = new URLSearchParams({ client_reference_id: tripId ? `${user.id}__${tripId}` : user.id });
  if (user.email) q.set('prefilled_email', user.email);
  return `${base}${base.includes('?') ? '&' : '?'}${q.toString()}`;
}

/** Who is signed in and which plan they have. Also picks up payments made before the account was matched. */
export function useMyPlan() {
  const { session, ready } = useAuth();
  const uid = session?.user.id;
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    if (!uid) return;
    let live = true;
    claimPurchases().catch(() => 0).then(() => getPlan()).then((p) => { if (live) setPlan(p); });
    return () => { live = false; };
  }, [uid]);
  return { user: session?.user ?? null, ready, plan: session ? plan : ('free' as Plan), refresh: () => getPlan().then(setPlan) };
}
