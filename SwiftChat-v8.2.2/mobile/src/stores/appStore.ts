import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { kv } from '@/lib/storage';

type WorkspaceId = string;
export type ThemeMode = 'system' | 'light' | 'dark';

export type SplashBackgroundStyle = 'solid' | 'gradient' | 'aurora';
export type SplashPattern = 'none' | 'dots' | 'grid' | 'rings';
export type SplashPreloaderStyle = 'dots' | 'spinner' | 'pulse' | 'bar' | 'none';

export interface SplashConfig {
  backgroundStyle: SplashBackgroundStyle;
  backgroundColor: string | null;
  accentColor: string | null;
  pattern: SplashPattern;
  preloader: SplashPreloaderStyle;
  showTagline: boolean;
}

export const DEFAULT_SPLASH_CONFIG: SplashConfig = {
  backgroundStyle: 'gradient',
  backgroundColor: null,
  accentColor: null,
  pattern: 'dots',
  preloader: 'dots',
  showTagline: true,
};

interface AppState {
  activeWorkspace: WorkspaceId | null;
  unreadInbox: number;
  /** Unread rows in `notifications` (header bell). */
  unreadNotifications: number;
  networkOnline: boolean;
  themeMode: ThemeMode;
  language: string;
  splashConfig: SplashConfig;
  splashPreviewNonce: number;
  setActiveWorkspace: (id: WorkspaceId | null) => void;
  setUnreadInbox: (n: number) => void;
  setUnreadNotifications: (n: number) => void;
  setNetworkOnline: (b: boolean) => void;
  setThemeMode: (m: ThemeMode) => void;
  setLanguage: (l: string) => void;
  setSplashConfig: (patch: Partial<SplashConfig>) => void;
  resetSplashConfig: () => void;
  triggerSplashPreview: () => void;
}

const mmkvStorage = {
  getItem: (name: string) => kv.getString(name) ?? null,
  setItem: (name: string, value: string) => kv.set(name, value),
  removeItem: (name: string) => kv.delete(name),
};

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      activeWorkspace: null,
      unreadInbox: 0,
      unreadNotifications: 0,
      networkOnline: true,
      themeMode: 'system',
      language: 'en',
      splashConfig: DEFAULT_SPLASH_CONFIG,
      splashPreviewNonce: 0,
      setActiveWorkspace: (id) => set({ activeWorkspace: id }),
      setUnreadInbox: (n) => set({ unreadInbox: n }),
      setUnreadNotifications: (n) => set({ unreadNotifications: n }),
      setNetworkOnline: (b) => set({ networkOnline: b }),
      setThemeMode: (m) => set({ themeMode: m }),
      setLanguage: (l) => set({ language: l }),
      setSplashConfig: (patch) =>
        set((s) => ({ splashConfig: { ...s.splashConfig, ...patch } })),
      resetSplashConfig: () => set({ splashConfig: DEFAULT_SPLASH_CONFIG }),
      triggerSplashPreview: () =>
        set((s) => ({ splashPreviewNonce: s.splashPreviewNonce + 1 })),
    }),
    {
      name: 'wacrm-app',
      storage: createJSONStorage(() => mmkvStorage),
      partialize: (state) => ({
        activeWorkspace: state.activeWorkspace,
        unreadInbox: state.unreadInbox,
        unreadNotifications: state.unreadNotifications,
        networkOnline: state.networkOnline,
        themeMode: state.themeMode,
        language: state.language,
        splashConfig: state.splashConfig,
      }),
    },
  ),
);
