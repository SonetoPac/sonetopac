'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { OfflineBanner } from '@/components/ui';

export type ConnectivityStatus = 'ONLINE' | 'DEGRADED' | 'OFFLINE';

interface ConnectivityContextValue {
  status: ConnectivityStatus;
  isOffline: boolean;
  checkNow: () => Promise<void>;
}

const ConnectivityContext = createContext<ConnectivityContextValue>({
  status: 'ONLINE',
  isOffline: false,
  checkNow: async () => {},
});

export function useConnectivity(): ConnectivityContextValue {
  return useContext(ConnectivityContext);
}

export function OfflineProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<ConnectivityStatus>('ONLINE');

  const checkNow = useCallback(async () => {
    try {
      const res = await fetch('/api/health', {
        method: 'GET',
        cache: 'no-store',
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        setStatus('ONLINE');
      } else {
        setStatus('DEGRADED');
      }
    } catch {
      setStatus(navigator.onLine ? 'DEGRADED' : 'OFFLINE');
    }
  }, []);

  useEffect(() => {
    const onOnline = () => {
      setStatus('ONLINE');
      void checkNow();
    };
    const onOffline = () => {
      void checkNow();
    };

    let timer: ReturnType<typeof setTimeout> | undefined;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      timer = setTimeout(() => {
        void checkNow();
      }, 0);
    }

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    return () => {
      if (timer) clearTimeout(timer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [checkNow]);

  const isOffline = status === 'OFFLINE';

  return (
    <ConnectivityContext.Provider value={{ status, isOffline, checkNow }}>
      <OfflineBanner isOffline={isOffline} />
      {children}
    </ConnectivityContext.Provider>
  );
}
