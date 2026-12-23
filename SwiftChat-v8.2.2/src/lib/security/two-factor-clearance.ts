/**
 * Browser storage helper for server-signed 2FA session clearance tokens.
 * Tokens are bound per user ID, cleared on sign-out and fresh sign-in, and
 * validated cryptographically by the server when gating protected routes.
 */
const STORAGE_PREFIX = "swiftchat.twofa.clearance.";

export function readTwoFactorClearance(userId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);
  } catch {
    return null;
  }
}

export function writeTwoFactorClearance(userId: string, token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, token);
  } catch {
    // ignore storage quota errors
  }
}

export function clearTwoFactorClearance(userId?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (userId) {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${userId}`);
      return;
    }
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k?.startsWith(STORAGE_PREFIX)) keys.push(k);
    }
    for (const k of keys) window.localStorage.removeItem(k);
  } catch {
    // ignore storage access errors
  }
}
