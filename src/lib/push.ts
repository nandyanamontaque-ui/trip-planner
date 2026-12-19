// Website notifications (web push) for reminders: to-dos coming due and travel documents expiring.
// The app (iPhone/Android) will use native notifications in a later build; this is web only.
import { Platform } from 'react-native';

import { supabase } from './supabase';

export type PushState = 'unsupported' | 'needs-home-screen' | 'blocked' | 'off' | 'on';

const isIos = () => typeof navigator !== 'undefined' && /iPad|iPhone|iPod/.test(navigator.userAgent);
const standalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true);

function supported() {
  return Platform.OS === 'web' && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration('/')) ?? navigator.serviceWorker.register('/sw.js', { scope: '/' });
}

export async function pushState(): Promise<PushState> {
  if (Platform.OS !== 'web') return 'unsupported';
  // iPhone only allows website notifications once Sendera is added to the Home Screen.
  if (!supported()) return isIos() && !standalone() ? 'needs-home-screen' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

function toKey(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Asks the browser for permission and saves this device. Returns the new state. */
export async function turnOnPush(uid: string, lang: string): Promise<PushState> {
  if (!supported()) return pushState();
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'blocked' : 'off';
  const reg = await registration();
  await navigator.serviceWorker.ready;
  const { data, error } = await supabase.functions.invoke('push', { body: { action: 'key' } });
  if (error || !data?.key) throw new Error('key');
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(data.key) }));
  const j = sub.toJSON();
  const r = await supabase.from('push_subs').upsert(
    { user_id: uid, endpoint: sub.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth, lang: lang === 'es' ? 'es' : 'en' },
    { onConflict: 'endpoint' },
  );
  if (r.error) throw r.error;
  return 'on';
}

/** Stops notifications on this device only. */
export async function turnOffPush(): Promise<PushState> {
  if (!supported()) return pushState();
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.from('push_subs').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
  return 'off';
}

export async function sendTestPush(): Promise<number> {
  const { data, error } = await supabase.functions.invoke('push', { body: { action: 'test' } });
  if (error) throw error;
  return data?.sent ?? 0;
}
