/**
 * Storage adapters:
 *  - SecureStore: session tokens, encryption keys (Keychain / Keystore).
 *  - kv: synchronous key/value cache (expo-sqlite kv-store) for offline data,
 *    feature flags and preferences. Same shape the old MMKV instance had.
 */
import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';

const memoryFallback = new Map<string, string>();

export const kv = {
  getString: (k: string): string | undefined => {
    try {
      return Storage.getItemSync(k) ?? memoryFallback.get(k);
    } catch {
      return memoryFallback.get(k);
    }
  },
  set: (k: string, v: string) => {
    memoryFallback.set(k, v);
    try {
      Storage.setItemSync(k, v);
    } catch {
      /* corrupt local sqlite cache on emulator/device: keep in-memory fallback */
    }
  },
  delete: (k: string) => {
    memoryFallback.delete(k);
    try {
      Storage.removeItemSync(k);
    } catch {
      /* ignore sqlite delete errors */
    }
  },
};

export const secureStorage = {
  async getItem(key: string) {
    return SecureStore.getItemAsync(key);
  },
  async setItem(key: string, value: string) {
    await SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
  },
  async removeItem(key: string) {
    await SecureStore.deleteItemAsync(key);
  },
};

// Adapter for @supabase/supabase-js
export const supabaseAuthStorage = {
  getItem: (k: string) => secureStorage.getItem(k),
  setItem: (k: string, v: string) => secureStorage.setItem(k, v),
  removeItem: (k: string) => secureStorage.removeItem(k),
};
