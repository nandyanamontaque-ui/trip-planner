import { useEffect } from 'react';
import { Platform } from 'react-native';

import { APP_NAME } from './config';

/** Sets the browser tab title on the web ("Colombia March 2027 · Sendera"), so tabs and history are easy to tell apart. */
export function useWebTitle(title: string | null | undefined) {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
  }, [title]);
}
