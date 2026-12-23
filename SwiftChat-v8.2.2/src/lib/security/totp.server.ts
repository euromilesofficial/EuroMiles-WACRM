/**
 * Server-only cryptographic primitives for 2FA (RFC 6238 TOTP, Email/SMS OTP
 * digests, SHA-256 one-time recovery codes, and HMAC session clearance tokens).
 */
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function generateBase32Secret(length = 32): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += BASE32_ALPHABET[bytes[i]! % 32];
  }
  return out;
}

export function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]+/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]!);
    if (idx === -1) {
      throw new Error("Invalid Base32 secret");
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/**
 * Generates an RFC 6238 6-digit TOTP code for the given Base32 secret.
 */
export function generateTotpCode(
  secret: string,
  timestampMs = Date.now(),
  periodSec = 30,
  digits = 6,
): string {
  const key = decodeBase32(secret);
  const counter = Math.floor(timestampMs / 1000 / periodSec);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));

  const digest = createHmac("sha1", key).update(counterBuf).digest();
  const offset = digest[digest.length - 1]! & 0x0f;
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff);

  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, "0");
}

function safeEqualStrings(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/**
 * Verifies a 6-digit TOTP code within `±window` 30-second steps.
 */
export function verifyTotpCode(
  secret: string,
  candidate: string,
  timestampMs = Date.now(),
  window = 1,
  periodSec = 30,
): boolean {
  const normalized = candidate.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized)) return false;

  let matched = false;
  for (let offset = -window; offset <= window; offset++) {
    try {
      const expected = generateTotpCode(secret, timestampMs + offset * periodSec * 1000, periodSec);
      if (safeEqualStrings(expected, normalized)) {
        matched = true;
      }
    } catch {
      return false;
    }
  }
  return matched;
}

export function generateNumericOtp(digits = 6): string {
  const max = 10 ** digits;
  return String(randomInt(0, max)).padStart(digits, "0");
}

export function hashChannelOtp(userId: string, channel: "email" | "sms", code: string): string {
  const normalized = code.replace(/\s+/g, "");
  return createHash("sha256").update(`${userId}:${channel}:${normalized}`, "utf8").digest("hex");
}

export function verifyHashedChannelOtp(
  expectedHash: string,
  userId: string,
  channel: "email" | "sms",
  candidate: string,
): boolean {
  const normalized = candidate.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized)) return false;
  const candidateHash = hashChannelOtp(userId, channel, normalized);
  return safeEqualStrings(expectedHash, candidateHash);
}

export function normalizeRecoveryCode(code: string): string {
  return code
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "");
}

/**
 * Matches Postgres `encode(extensions.digest(_code, 'sha256'), 'hex')` in `regenerate_recovery_codes()`.
 */
export function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(normalizeRecoveryCode(code), "utf8").digest("hex");
}

export function generateRecoveryCodesBatch(count = 10): {
  plaintextCodes: string[];
  hashes: string[];
} {
  const plaintextCodes: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < count; i++) {
    const code = randomBytes(5).toString("hex").toLowerCase();
    plaintextCodes.push(code);
    hashes.push(hashRecoveryCode(code));
  }
  return { plaintextCodes, hashes };
}

/**
 * Verifies a candidate recovery code against SHA-256 digests and removes the
 * matched digest so each recovery code can only be redeemed once.
 */
export function consumeRecoveryCode(
  storedHashes: readonly string[],
  candidateCode: string,
): { matched: boolean; remaining: string[] } {
  const normalized = normalizeRecoveryCode(candidateCode);
  if (!normalized) {
    return { matched: false, remaining: [...storedHashes] };
  }
  const candidateHash = hashRecoveryCode(normalized);
  let matchedIndex = -1;

  for (let i = 0; i < storedHashes.length; i++) {
    const stored = storedHashes[i] ?? "";
    if (safeEqualStrings(stored.toLowerCase(), candidateHash)) {
      matchedIndex = i;
    }
  }

  if (matchedIndex === -1) {
    return { matched: false, remaining: [...storedHashes] };
  }

  return {
    matched: true,
    remaining: storedHashes.filter((_, idx) => idx !== matchedIndex),
  };
}

function resolveSigningSecret(): string {
  return (
    process.env.SESSION_SECRET ||
    process.env.APP_USER_CONNECTION_KEY_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "swiftchat-local-dev-2fa-fallback"
  );
}

export const DEFAULT_CLEARANCE_TTL_MS = 12 * 60 * 60 * 1000;

export function signTwoFactorClearance(
  userId: string,
  secret = resolveSigningSecret(),
  issuedAt = Date.now(),
): string {
  const payload = Buffer.from(JSON.stringify({ uid: userId, iat: issuedAt }), "utf8").toString(
    "base64url",
  );
  const sig = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

export function verifyTwoFactorClearanceToken(
  token: string | null | undefined,
  expectedUserId: string,
  secret = resolveSigningSecret(),
  nowMs = Date.now(),
  maxAgeMs = DEFAULT_CLEARANCE_TTL_MS,
): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts as [string, string];
  const expectedSig = createHmac("sha256", secret).update(payload).digest("base64url");
  if (!safeEqualStrings(sig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      uid?: string;
      iat?: number;
    };
    if (!parsed.uid || parsed.uid !== expectedUserId) return false;
    if (typeof parsed.iat !== "number" || !Number.isFinite(parsed.iat)) return false;
    if (nowMs - parsed.iat > maxAgeMs || parsed.iat > nowMs + 60_000) return false;
    return true;
  } catch {
    return false;
  }
}
