import { useEffect, useRef, type ReactNode } from 'react';
import * as Network from 'expo-network';
import { useAppStore } from '@/stores/appStore';
import { flush, pending } from './outbox';
import { queryClient } from '@/api/queryClient';

/**
 * Watches connectivity, flushes the offline outbox on reconnect,
 * and invalidates React Query caches only when recovering from offline
 * or after flushing queued offline mutations.
 */
export function NetworkGate({ children }: { children: ReactNode }) {
  const setOnline = useAppStore((s) => s.setNetworkOnline);
  const wasOnlineRef = useRef(useAppStore.getState().networkOnline);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      const state = await Network.getNetworkStateAsync();
      const online = !!state.isConnected && !!state.isInternetReachable;
      if (!alive) return;
      const wasOnline = wasOnlineRef.current;
      wasOnlineRef.current = online;
      if (online !== wasOnline) setOnline(online);

      if (online) {
        const hadPending = pending().length > 0;
        if (hadPending) {
          await flush().catch(() => {});
          if (alive) void queryClient.invalidateQueries();
        } else if (!wasOnline) {
          void queryClient.invalidateQueries();
        }
      }
    };
    void check();
    const t = setInterval(check, 10_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [setOnline]);

  return <>{children}</>;
}
