import { AppState } from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { QueryClient, focusManager, onlineManager } from "@tanstack/react-query";
import { useAppStore } from "@/stores/appStore";
import { persistQueryClient } from "@tanstack/react-query-persist-client";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { kv } from "@/lib/storage";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 24 * 60 * 60 * 1000, // 1 day — offline cache
      retry: 2,
      networkMode: "offlineFirst",
    },
    mutations: { networkMode: "offlineFirst", retry: 1 },
  },
});

// React Native has no window focus/online events, so React Query never refetched when the
// app came back to the foreground or the network returned — screens kept showing old data
// after changes on the web. Wire both to AppState / NetInfo.
focusManager.setEventListener((handleFocus) => {
  const sub = AppState.addEventListener("change", (s) => handleFocus(s === "active"));
  return () => sub.remove();
});
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((s) => setOnline(s.isConnected !== false)),
);

// Many list keys don't include the workspace id, so after a workspace switch (in the app or
// followed from the web) drop cached rows and refetch for the new workspace.
let lastWorkspace = useAppStore.getState().activeWorkspace;
useAppStore.subscribe((s) => {
  if (s.activeWorkspace === lastWorkspace) return;
  const hadOne = lastWorkspace != null;
  lastWorkspace = s.activeWorkspace;
  if (hadOne) void queryClient.resetQueries();
});

// MMKV-backed persister (wrapper matching AsyncStorage interface).
const persister = createAsyncStoragePersister({
  storage: {
    getItem: async (k) => kv.getString(k) ?? null,
    setItem: async (k, v) => kv.set(k, v),
    removeItem: async (k) => kv.delete(k),
  },
  key: "wacrm-query-cache",
  throttleTime: 1_000,
});

persistQueryClient({
  queryClient,
  persister,
  maxAge: 24 * 60 * 60 * 1000,
  buster: "v1",
});
