import type { PasswordPolicy } from "@/hooks/use-security";

export const DEFAULT_MIN_PASSWORD_LENGTH = 8;

const COMMON_PASSWORDS = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "password",
  "password1",
  "password123",
  "qwerty123",
  "qwertyuiop",
  "letmein1",
  "welcome1",
  "admin123",
  "iloveyou",
  "abc12345",
  "passw0rd",
]);

export type EffectivePasswordRules = {
  minLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSymbol: boolean;
  disallowCommon: boolean;
  hasOrgPolicy: boolean;
};

export type PasswordValidationIssue =
  "minLength" | "uppercase" | "lowercase" | "number" | "symbol" | "common" | "mismatch";

export type PasswordValidationResult = { ok: true } | { ok: false; issue: PasswordValidationIssue };

/**
 * Resolves workspace password rules from `password_policy`, falling back to
 * the platform 8-character baseline when no organization policy is configured.
 */
export function resolvePasswordRules(
  policy?: Partial<PasswordPolicy> | null,
): EffectivePasswordRules {
  if (!policy) {
    return {
      minLength: DEFAULT_MIN_PASSWORD_LENGTH,
      requireUppercase: false,
      requireLowercase: false,
      requireNumber: false,
      requireSymbol: false,
      disallowCommon: false,
      hasOrgPolicy: false,
    };
  }

  return {
    minLength: Math.max(DEFAULT_MIN_PASSWORD_LENGTH, policy.min_length ?? 12),
    requireUppercase: Boolean(policy.require_uppercase),
    requireLowercase: Boolean(policy.require_lowercase),
    requireNumber: Boolean(policy.require_number),
    requireSymbol: Boolean(policy.require_symbol),
    disallowCommon: Boolean(policy.disallow_common),
    hasOrgPolicy: true,
  };
}

/**
 * Validates a new password and confirmation against the resolved rules.
 */
export function validatePasswordChange(
  password: string,
  confirm: string,
  rules: EffectivePasswordRules,
): PasswordValidationResult {
  if (password.length < rules.minLength) {
    return { ok: false, issue: "minLength" };
  }
  if (rules.requireUppercase && !/[A-Z]/.test(password)) {
    return { ok: false, issue: "uppercase" };
  }
  if (rules.requireLowercase && !/[a-z]/.test(password)) {
    return { ok: false, issue: "lowercase" };
  }
  if (rules.requireNumber && !/[0-9]/.test(password)) {
    return { ok: false, issue: "number" };
  }
  if (rules.requireSymbol && !/[^A-Za-z0-9]/.test(password)) {
    return { ok: false, issue: "symbol" };
  }
  if (rules.disallowCommon && COMMON_PASSWORDS.has(password.trim().toLowerCase())) {
    return { ok: false, issue: "common" };
  }
  if (password !== confirm) {
    return { ok: false, issue: "mismatch" };
  }
  return { ok: true };
}
