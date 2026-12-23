import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { sbAny } from "@/lib/supabase/untyped";

export type TwoFactorMethod = "totp" | "email" | "sms";

export interface TwoFactorProviderReadiness {
  ready: boolean;
  provider: string | null;
  senderLabel: string | null;
}

export interface TwoFactorStatusSnapshot {
  enabled: boolean;
  method: TwoFactorMethod;
  totpConfigured: boolean;
  totpPending: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  emailAddress: string | null;
  phoneNumber: string | null;
  recoveryCodesRemaining: number;
  verifiedAt: string | null;
  lastUsedAt: string | null;
  emailProvider: TwoFactorProviderReadiness;
  smsProvider: TwoFactorProviderReadiness;
}

type PendingOtpRecord = {
  channel: "email" | "sms";
  purpose: "setup" | "challenge" | "test";
  hash: string;
  destination: string;
  expiresAt: number;
  attempts: number;
  sentAt: number;
};

type TwoFaAppMetadata = {
  emailEnabled?: boolean;
  smsEnabled?: boolean;
  smsPhone?: string | null;
  pendingOtp?: PendingOtpRecord | null;
};

type User2FARow = {
  user_id: string;
  enabled: boolean;
  method: TwoFactorMethod;
  secret: string | null;
  recovery_codes: string[];
  verified_at: string | null;
  last_used_at: string | null;
};

const E164_RE = /^\+[1-9]\d{6,14}$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function normalizePhone(input: string): string {
  const cleaned = input.trim().replace(/[\s()-]/g, "");
  return cleaned.startsWith("00") ? `+${cleaned.slice(2)}` : cleaned;
}

function readTwoFaMeta(appMeta: Record<string, unknown> | undefined): TwoFaAppMetadata {
  const raw = appMeta?.twofa;
  if (!raw || typeof raw !== "object") return {};
  return raw as TwoFaAppMetadata;
}

async function resolveUserWorkspaces(
  admin: Parameters<typeof sbAny>[0],
  userId: string,
): Promise<string[]> {
  const { data } = await sbAny(admin)
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", userId)
    .eq("status", "active");
  return ((data ?? []) as Array<{ workspace_id: string }>).map((r) => r.workspace_id);
}

export async function findEmailSender(admin: Parameters<typeof sbAny>[0], userId: string) {
  const envKey = process.env.RESEND_API_KEY?.trim();
  const envFrom = (process.env.RESEND_FROM_EMAIL || process.env.EMAIL_FROM || "").trim();
  if (envKey && envFrom) {
    return {
      kind: "env-resend" as const,
      apiKey: envKey,
      fromEmail: envFrom,
      fromName: process.env.VITE_BRAND_NAME || "SwiftChat",
    };
  }

  const workspaceIds = await resolveUserWorkspaces(admin, userId);
  if (workspaceIds.length === 0) return null;

  const { data: accounts } = await sbAny(admin)
    .from("email_accounts")
    .select(
      "id, provider, from_email, from_name, reply_to, api_key_ciphertext, oauth_refresh_token_ciphertext, status",
    )
    .in("workspace_id", workspaceIds)
    .eq("status", "connected")
    .in("provider", ["resend", "gmail"])
    .order("connected_at", { ascending: false });

  for (const row of (accounts ?? []) as Array<{
    provider: string;
    from_email: string | null;
    from_name: string | null;
    reply_to: string | null;
    api_key_ciphertext: string | null;
    oauth_refresh_token_ciphertext: string | null;
  }>) {
    if (row.provider === "resend" && row.from_email && row.api_key_ciphertext) {
      return {
        kind: "workspace-resend" as const,
        apiKeyCipher: row.api_key_ciphertext,
        fromEmail: row.from_email,
        fromName: row.from_name,
        replyTo: row.reply_to,
      };
    }
    if (row.provider === "gmail" && row.from_email && row.oauth_refresh_token_ciphertext) {
      return {
        kind: "workspace-gmail" as const,
        refreshCipher: row.oauth_refresh_token_ciphertext,
        fromEmail: row.from_email,
        fromName: row.from_name,
      };
    }
  }
  return null;
}

async function findSmsSender(admin: Parameters<typeof sbAny>[0], userId: string) {
  const envSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const envToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const envFrom = process.env.TWILIO_FROM_NUMBER?.trim();
  if (envSid && envToken && envFrom) {
    return {
      kind: "env-twilio" as const,
      accountSid: envSid,
      authToken: envToken,
      from: envFrom,
    };
  }

  const workspaceIds = await resolveUserWorkspaces(admin, userId);
  if (workspaceIds.length === 0) return null;

  const { data: accounts } = await sbAny(admin)
    .from("sms_accounts")
    .select("provider, phone_number, account_sid, auth_token_ciphertext, status")
    .in("workspace_id", workspaceIds)
    .eq("status", "connected")
    .eq("provider", "twilio")
    .order("connected_at", { ascending: false });

  for (const row of (accounts ?? []) as Array<{
    phone_number: string;
    account_sid: string | null;
    auth_token_ciphertext: string | null;
  }>) {
    if (row.phone_number && row.account_sid && row.auth_token_ciphertext) {
      return {
        kind: "workspace-twilio" as const,
        accountSid: row.account_sid,
        authTokenCipher: row.auth_token_ciphertext,
        from: row.phone_number,
      };
    }
  }
  return null;
}

async function deliverEmailOtp(
  sender: NonNullable<Awaited<ReturnType<typeof findEmailSender>>>,
  toEmail: string,
  code: string,
) {
  const brand = process.env.VITE_BRAND_NAME || "SwiftChat";
  const subject = `${brand} verification code: ${code}`;
  const text = `Your ${brand} two-factor authentication code is ${code}. This code expires in 10 minutes. If you did not request this code, ignore this message and review your account security.`;
  await deliverEmail(sender, toEmail, subject, text);
}

/** Send a plain-text e-mail through a sender found by findEmailSender. */
export async function deliverEmail(
  sender: NonNullable<Awaited<ReturnType<typeof findEmailSender>>>,
  toEmail: string,
  subject: string,
  text: string,
) {
  if (sender.kind === "env-resend") {
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${sender.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: sender.fromName ? `${sender.fromName} <${sender.fromEmail}>` : sender.fromEmail,
        to: [toEmail],
        subject,
        text,
      }),
    });
    if (!resp.ok) {
      const json = (await resp.json().catch(() => ({}))) as { message?: string };
      throw new Error(json.message ?? `Email send failed with HTTP ${resp.status}`);
    }
    return;
  }

  if (sender.kind === "workspace-resend") {
    const { sendResendEmail } = await import("@/lib/email/send.server");
    await sendResendEmail({
      apiKeyCipher: sender.apiKeyCipher,
      fromEmail: sender.fromEmail,
      fromName: sender.fromName,
      replyTo: sender.replyTo,
      to: toEmail,
      subject,
      text,
    });
    return;
  }

  const [{ decryptToken }, { googleAccessTokenFromRefreshToken }, { sendGmailEmail }] =
    await Promise.all([
      import("@/lib/instagram/token-crypto.server"),
      import("@/lib/integrations/google-oauth.server"),
      import("@/lib/email/gmail.server"),
    ]);
  const accessToken = await googleAccessTokenFromRefreshToken(decryptToken(sender.refreshCipher));
  await sendGmailEmail({
    accessToken,
    fromEmail: sender.fromEmail,
    fromName: sender.fromName,
    to: toEmail,
    subject,
    text,
  });
}

async function deliverSmsOtp(
  sender: NonNullable<Awaited<ReturnType<typeof findSmsSender>>>,
  toPhone: string,
  code: string,
) {
  const brand = process.env.VITE_BRAND_NAME || "SwiftChat";
  const body = `Your ${brand} verification code is ${code}. Expires in 10 minutes.`;

  if (sender.kind === "env-twilio") {
    const auth = Buffer.from(`${sender.accountSid}:${sender.authToken}`).toString("base64");
    const resp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sender.accountSid)}/Messages.json`,
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ From: sender.from, To: toPhone, Body: body }),
      },
    );
    if (!resp.ok) {
      const json = (await resp.json().catch(() => ({}))) as { message?: string };
      throw new Error(json.message ?? `Twilio SMS failed with HTTP ${resp.status}`);
    }
    return;
  }

  const { sendTwilioSms } = await import("@/lib/sms/send.server");
  await sendTwilioSms({
    accountSid: sender.accountSid,
    authTokenCipher: sender.authTokenCipher,
    from: sender.from,
    to: toPhone,
    body,
  });
}

async function recordMfaAudit(
  userSupabase: Parameters<typeof sbAny>[0],
  userId: string,
  event: "mfa_challenge" | "mfa_success" | "mfa_failed",
  failureReason?: string,
) {
  try {
    await sbAny(userSupabase).rpc("record_login_attempt", {
      _user_id: userId,
      _event: event,
      _ip: null,
      _user_agent: null,
      _device: null,
      _failure_reason: failureReason ?? null,
    });
  } catch {
    // best-effort logging
  }
}

async function readSnapshot(
  userSupabase: Parameters<typeof sbAny>[0],
  userId: string,
): Promise<{
  snapshot: TwoFactorStatusSnapshot;
  row: User2FARow | null;
  meta: TwoFaAppMetadata;
  appMetaRaw: Record<string, unknown>;
}> {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const [twoFaRes, profileRes, authRes, emailSender, smsSender] = await Promise.all([
    sbAny(userSupabase).from("user_2fa").select("*").eq("user_id", userId).maybeSingle(),
    sbAny(userSupabase).from("profiles").select("email, phone").eq("id", userId).maybeSingle(),
    supabaseAdmin.auth.admin.getUserById(userId),
    findEmailSender(supabaseAdmin, userId).catch(() => null),
    findSmsSender(supabaseAdmin, userId).catch(() => null),
  ]);

  const row = (twoFaRes.data ?? null) as User2FARow | null;
  const profile = (profileRes.data ?? null) as {
    email?: string | null;
    phone?: string | null;
  } | null;
  const authUser = authRes.data?.user;
  const appMetaRaw = ((authUser?.app_metadata ?? {}) as Record<string, unknown>) || {};
  const meta = readTwoFaMeta(appMetaRaw);

  const method: TwoFactorMethod =
    row?.method === "email" || row?.method === "sms" ? row.method : "totp";
  const totpConfigured = Boolean(row?.enabled && row?.secret);
  const totpPending = Boolean(!row?.enabled && row?.secret);
  const emailEnabled = Boolean(row?.enabled && (meta.emailEnabled || method === "email"));
  const smsEnabled = Boolean(row?.enabled && (meta.smsEnabled || method === "sms"));

  const snapshot: TwoFactorStatusSnapshot = {
    enabled: Boolean(row?.enabled),
    method,
    totpConfigured,
    totpPending,
    emailEnabled,
    smsEnabled,
    emailAddress: authUser?.email ?? profile?.email ?? null,
    phoneNumber: meta.smsPhone ?? profile?.phone ?? null,
    recoveryCodesRemaining: (row?.recovery_codes ?? []).length,
    verifiedAt: row?.verified_at ?? null,
    lastUsedAt: row?.last_used_at ?? null,
    emailProvider: emailSender
      ? {
          ready: true,
          provider: emailSender.kind === "workspace-gmail" ? "Gmail" : "Resend",
          senderLabel: emailSender.fromEmail,
        }
      : { ready: false, provider: null, senderLabel: null },
    smsProvider: smsSender
      ? {
          ready: true,
          provider: "Twilio",
          senderLabel: smsSender.from,
        }
      : { ready: false, provider: null, senderLabel: null },
  };

  return { snapshot, row, meta, appMetaRaw };
}

async function writeTwoFaMeta(
  userId: string,
  appMetaRaw: Record<string, unknown>,
  patch: TwoFaAppMetadata,
) {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  const current = readTwoFaMeta(appMetaRaw);
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    app_metadata: {
      ...appMetaRaw,
      twofa: {
        ...current,
        ...patch,
      },
    },
  });
  if (error) throw new Error(error.message);
}

export const getTwoFactorStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { snapshot } = await readSnapshot(context.supabase, context.userId);
    return snapshot;
  });

export const verifyTwoFactorClearance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { clearanceToken: string | null }) =>
    z.object({ clearanceToken: z.string().nullable() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: twoFa } = await sbAny(context.supabase)
      .from("user_2fa")
      .select("enabled")
      .eq("user_id", context.userId)
      .maybeSingle();

    const enabled = Boolean((twoFa as { enabled?: boolean } | null)?.enabled);
    if (!enabled) {
      return { required: false, valid: true };
    }
    const { verifyTwoFactorClearanceToken } = await import("./totp.server");
    const valid = verifyTwoFactorClearanceToken(data.clearanceToken, context.userId);
    return { required: true, valid };
  });

export const startTotpSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input?: { issuer?: string }) =>
    z
      .object({
        issuer: z.string().trim().min(1).max(60).optional(),
      })
      .optional()
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { isDemoSessionActive, DemoModeBlockedError } = await import("@/lib/demo/mode.server");
    if (isDemoSessionActive()) {
      throw new DemoModeBlockedError("Enabling two-factor authentication");
    }

    const { generateBase32Secret } = await import("./totp.server");
    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
    const { data: authData } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    const { data: current } = await sbAny(context.supabase)
      .from("user_2fa")
      .select("enabled, method")
      .eq("user_id", context.userId)
      .maybeSingle();

    const existing = current as { enabled?: boolean; method?: TwoFactorMethod } | null;
    const secret = generateBase32Secret(32);
    const email = authData.user?.email ?? "user";
    const issuer = data?.issuer || process.env.VITE_BRAND_NAME || "SwiftChat";
    const otpauthUrl = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`;

    // Preserve active Email/SMS 2FA if already enabled while preparing TOTP.
    const { error } = await sbAny(context.supabase)
      .from("user_2fa")
      .upsert({
        user_id: context.userId,
        method: existing?.enabled && existing.method ? existing.method : "totp",
        secret,
        enabled: Boolean(existing?.enabled),
      });
    if (error) throw new Error(error.message);

    return { secret, otpauthUrl };
  });

export const confirmTotpSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { code: string; makePrimary?: boolean }) =>
    z
      .object({
        code: z.string().trim().min(6).max(12),
        makePrimary: z.boolean().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { isDemoSessionActive, DemoModeBlockedError } = await import("@/lib/demo/mode.server");
    if (isDemoSessionActive()) {
      throw new DemoModeBlockedError("Enabling two-factor authentication");
    }
    const { verifyTotpCode, generateRecoveryCodesBatch, signTwoFactorClearance } =
      await import("./totp.server");
    const { row } = await readSnapshot(context.supabase, context.userId);
    if (!row?.secret) {
      throw new Error("TOTP setup has not been started yet.");
    }
    if (!verifyTotpCode(row.secret, data.code)) {
      await recordMfaAudit(context.supabase, context.userId, "mfa_failed", "invalid_totp_setup");
      throw new Error("Invalid 6-digit authenticator code. Check your device clock and try again.");
    }

    const nowIso = new Date().toISOString();
    let generatedCodes: string[] | null = null;
    let hashes = row.recovery_codes ?? [];
    if (hashes.length === 0) {
      const batch = generateRecoveryCodesBatch(10);
      generatedCodes = batch.plaintextCodes;
      hashes = batch.hashes;
    }

    const nextMethod: TwoFactorMethod =
      data.makePrimary !== false || !row.enabled ? "totp" : row.method;

    const { error } = await sbAny(context.supabase)
      .from("user_2fa")
      .update({
        enabled: true,
        method: nextMethod,
        recovery_codes: hashes,
        verified_at: nowIso,
        last_used_at: nowIso,
      })
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);

    await recordMfaAudit(context.supabase, context.userId, "mfa_success");
    return {
      ok: true,
      recoveryCodes: generatedCodes,
      clearanceToken: signTwoFactorClearance(context.userId),
    };
  });

export const saveTwoFactorPhone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { phone: string }) =>
    z.object({ phone: z.string().trim().min(6).max(24) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { isDemoSessionActive, DemoModeBlockedError } = await import("@/lib/demo/mode.server");
    if (isDemoSessionActive()) {
      throw new DemoModeBlockedError("Saving SMS phone number");
    }

    const normalized = normalizePhone(data.phone);
    if (!E164_RE.test(normalized)) {
      throw new Error("Enter a valid international phone number, e.g. +8801712345678");
    }

    const { appMetaRaw } = await readSnapshot(context.supabase, context.userId);
    await writeTwoFaMeta(context.userId, appMetaRaw, { smsPhone: normalized });
    await sbAny(context.supabase)
      .from("profiles")
      .update({ phone: normalized })
      .eq("id", context.userId);

    return { phone: normalized };
  });

export const sendTwoFactorOtp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      channel: "email" | "sms";
      purpose: "setup" | "challenge" | "test";
      phone?: string;
    }) =>
      z
        .object({
          channel: z.enum(["email", "sms"]),
          purpose: z.enum(["setup", "challenge", "test"]),
          phone: z.string().trim().max(24).optional(),
        })
        .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { isDemoSessionActive, DemoModeBlockedError } = await import("@/lib/demo/mode.server");
    if (isDemoSessionActive()) {
      throw new DemoModeBlockedError("Sending two-factor OTP");
    }

    const { snapshot, meta, appMetaRaw } = await readSnapshot(context.supabase, context.userId);
    if (
      meta.pendingOtp &&
      Date.now() - meta.pendingOtp.sentAt < OTP_RESEND_COOLDOWN_MS &&
      meta.pendingOtp.channel === data.channel
    ) {
      const waitSec = Math.ceil(
        (OTP_RESEND_COOLDOWN_MS - (Date.now() - meta.pendingOtp.sentAt)) / 1000,
      );
      throw new Error(`Please wait ${waitSec}s before requesting another code.`);
    }

    const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
    const { generateNumericOtp, hashChannelOtp } = await import("./totp.server");

    let destination = "";
    const code = generateNumericOtp(6);

    if (data.channel === "email") {
      if (!snapshot.emailAddress) {
        throw new Error("No email address is associated with your account.");
      }
      const sender = await findEmailSender(supabaseAdmin, context.userId);
      if (!sender) {
        throw new Error(
          "No connected Email provider (Resend or Gmail) found. Configure one under API Configurations -> Email Accounts.",
        );
      }
      destination = snapshot.emailAddress;
      await deliverEmailOtp(sender, destination, code);
    } else {
      const candidatePhone = normalizePhone(data.phone || snapshot.phoneNumber || "");
      if (!E164_RE.test(candidatePhone)) {
        throw new Error("Save a valid international phone number (e.g. +8801712345678) first.");
      }
      const sender = await findSmsSender(supabaseAdmin, context.userId);
      if (!sender) {
        throw new Error(
          "No connected Twilio SMS number found. Configure one under API Configurations -> SMS Numbers.",
        );
      }
      destination = candidatePhone;
      await deliverSmsOtp(sender, destination, code);
      if (data.phone) {
        await sbAny(context.supabase)
          .from("profiles")
          .update({ phone: destination })
          .eq("id", context.userId);
      }
    }

    await writeTwoFaMeta(context.userId, appMetaRaw, {
      ...(data.channel === "sms" ? { smsPhone: destination } : {}),
      pendingOtp: {
        channel: data.channel,
        purpose: data.purpose,
        hash: hashChannelOtp(context.userId, data.channel, code),
        destination,
        expiresAt: Date.now() + OTP_TTL_MS,
        attempts: 0,
        sentAt: Date.now(),
      },
    });

    if (data.purpose === "challenge") {
      await recordMfaAudit(context.supabase, context.userId, "mfa_challenge");
    }

    return { ok: true, destination };
  });

export const verifyTwoFactorOtp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      channel: "email" | "sms";
      code: string;
      purpose: "setup" | "challenge" | "test";
      makePrimary?: boolean;
    }) =>
      z
        .object({
          channel: z.enum(["email", "sms"]),
          code: z.string().trim().min(6).max(12),
          purpose: z.enum(["setup", "challenge", "test"]),
          makePrimary: z.boolean().optional(),
        })
        .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { isDemoSessionActive, DemoModeBlockedError } = await import("@/lib/demo/mode.server");
    if (isDemoSessionActive()) {
      throw new DemoModeBlockedError("Verifying two-factor OTP");
    }

    const { verifyHashedChannelOtp, generateRecoveryCodesBatch, signTwoFactorClearance } =
      await import("./totp.server");
    const { row, meta, appMetaRaw } = await readSnapshot(context.supabase, context.userId);
    const pending = meta.pendingOtp;

    if (!pending || pending.channel !== data.channel) {
      throw new Error("No active OTP request found. Request a new code first.");
    }
    if (Date.now() > pending.expiresAt) {
      await writeTwoFaMeta(context.userId, appMetaRaw, { pendingOtp: null });
      throw new Error("That verification code has expired. Request a new code.");
    }
    if (!verifyHashedChannelOtp(pending.hash, context.userId, data.channel, data.code)) {
      const nextAttempts = pending.attempts + 1;
      await writeTwoFaMeta(context.userId, appMetaRaw, {
        pendingOtp:
          nextAttempts >= MAX_OTP_ATTEMPTS ? null : { ...pending, attempts: nextAttempts },
      });
      await recordMfaAudit(
        context.supabase,
        context.userId,
        "mfa_failed",
        `invalid_${data.channel}_otp`,
      );
      throw new Error(
        nextAttempts >= MAX_OTP_ATTEMPTS
          ? "Too many incorrect attempts. Request a new verification code."
          : "Invalid 6-digit verification code.",
      );
    }

    const nowIso = new Date().toISOString();
    let generatedCodes: string[] | null = null;
    let hashes = row?.recovery_codes ?? [];

    if (data.purpose === "setup") {
      if (hashes.length === 0) {
        const batch = generateRecoveryCodesBatch(10);
        generatedCodes = batch.plaintextCodes;
        hashes = batch.hashes;
      }
      const nextMethod: TwoFactorMethod =
        data.makePrimary || !row?.enabled ? data.channel : row.method;

      const { error } = await sbAny(context.supabase)
        .from("user_2fa")
        .upsert({
          user_id: context.userId,
          enabled: true,
          method: nextMethod,
          secret: row?.secret ?? null,
          recovery_codes: hashes,
          verified_at: row?.verified_at ?? nowIso,
          last_used_at: nowIso,
        });
      if (error) throw new Error(error.message);
    } else {
      await sbAny(context.supabase)
        .from("user_2fa")
        .update({ last_used_at: nowIso })
        .eq("user_id", context.userId);
    }

    await writeTwoFaMeta(context.userId, appMetaRaw, {
      ...(data.channel === "email" ? { emailEnabled: true } : { smsEnabled: true }),
      pendingOtp: null,
    });

    await recordMfaAudit(context.supabase, context.userId, "mfa_success");
    return {
      ok: true,
      recoveryCodes: generatedCodes,
      clearanceToken: signTwoFactorClearance(context.userId),
    };
  });

export const verifyTwoFactorChallenge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { mode: "totp" | "recovery"; code: string }) =>
    z
      .object({
        mode: z.enum(["totp", "recovery"]),
        code: z.string().trim().min(6).max(32),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { verifyTotpCode, consumeRecoveryCode, signTwoFactorClearance } =
      await import("./totp.server");
    const { row } = await readSnapshot(context.supabase, context.userId);

    if (!row?.enabled) {
      return {
        ok: true,
        remainingCodes: 0,
        clearanceToken: signTwoFactorClearance(context.userId),
      };
    }

    const nowIso = new Date().toISOString();

    if (data.mode === "totp") {
      if (!row.secret) {
        throw new Error("Authenticator app is not configured for this account.");
      }
      if (!verifyTotpCode(row.secret, data.code)) {
        await recordMfaAudit(context.supabase, context.userId, "mfa_failed", "invalid_totp");
        throw new Error("Invalid 6-digit authenticator code.");
      }
      const { error } = await sbAny(context.supabase)
        .from("user_2fa")
        .update({ last_used_at: nowIso })
        .eq("user_id", context.userId);
      if (error) throw new Error(error.message);

      await recordMfaAudit(context.supabase, context.userId, "mfa_success");
      return {
        ok: true,
        remainingCodes: (row.recovery_codes ?? []).length,
        clearanceToken: signTwoFactorClearance(context.userId),
      };
    }

    const consumed = consumeRecoveryCode(row.recovery_codes ?? [], data.code);
    if (!consumed.matched) {
      await recordMfaAudit(context.supabase, context.userId, "mfa_failed", "invalid_recovery_code");
      throw new Error("Recovery code is invalid or has already been used.");
    }

    const { error } = await sbAny(context.supabase)
      .from("user_2fa")
      .update({
        recovery_codes: consumed.remaining,
        last_used_at: nowIso,
      })
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);

    await recordMfaAudit(context.supabase, context.userId, "mfa_success");
    return {
      ok: true,
      remainingCodes: consumed.remaining.length,
      clearanceToken: signTwoFactorClearance(context.userId),
    };
  });

export const setPrimaryTwoFactorMethod = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { method: TwoFactorMethod }) =>
    z.object({ method: z.enum(["totp", "email", "sms"]) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { isDemoSessionActive, DemoModeBlockedError } = await import("@/lib/demo/mode.server");
    if (isDemoSessionActive()) {
      throw new DemoModeBlockedError("Updating primary two-factor method");
    }
    const { snapshot } = await readSnapshot(context.supabase, context.userId);
    if (data.method === "totp" && !snapshot.totpConfigured) {
      throw new Error("Set up your authenticator app before making it primary.");
    }
    if (data.method === "email" && !snapshot.emailEnabled) {
      throw new Error("Verify Email OTP before making it primary.");
    }
    if (data.method === "sms" && !snapshot.smsEnabled) {
      throw new Error("Verify SMS OTP before making it primary.");
    }

    const { error } = await sbAny(context.supabase)
      .from("user_2fa")
      .update({ method: data.method })
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);

    return { ok: true, method: data.method };
  });

export const disableTwoFactorChannel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { channel: "totp" | "email" | "sms" | "all" }) =>
    z.object({ channel: z.enum(["totp", "email", "sms", "all"]) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { isDemoSessionActive, DemoModeBlockedError } = await import("@/lib/demo/mode.server");
    if (isDemoSessionActive()) {
      throw new DemoModeBlockedError("Updating two-factor authentication");
    }

    const { snapshot, row, appMetaRaw } = await readSnapshot(context.supabase, context.userId);

    if (data.channel === "all") {
      await sbAny(context.supabase)
        .from("user_2fa")
        .update({ enabled: false, secret: null, recovery_codes: [] })
        .eq("user_id", context.userId);
      await writeTwoFaMeta(context.userId, appMetaRaw, {
        emailEnabled: false,
        smsEnabled: false,
        pendingOtp: null,
      });
      return { ok: true, stillEnabled: false };
    }

    const remainTotp = data.channel !== "totp" && snapshot.totpConfigured;
    const remainEmail = data.channel !== "email" && snapshot.emailEnabled;
    const remainSms = data.channel !== "sms" && snapshot.smsEnabled;
    const stillEnabled = remainTotp || remainEmail || remainSms;

    const nextMethod: TwoFactorMethod = remainTotp
      ? row?.method === "email" && remainEmail
        ? "email"
        : row?.method === "sms" && remainSms
          ? "sms"
          : "totp"
      : remainEmail
        ? "email"
        : "sms";

    const { error } = await sbAny(context.supabase)
      .from("user_2fa")
      .update({
        enabled: stillEnabled,
        method: stillEnabled ? nextMethod : "totp",
        ...(data.channel === "totp" ? { secret: null } : {}),
        ...(!stillEnabled ? { recovery_codes: [] } : {}),
      })
      .eq("user_id", context.userId);
    if (error) throw new Error(error.message);

    await writeTwoFaMeta(context.userId, appMetaRaw, {
      ...(data.channel === "email" ? { emailEnabled: false } : {}),
      ...(data.channel === "sms" ? { smsEnabled: false } : {}),
      pendingOtp: null,
    });

    return { ok: true, stillEnabled };
  });

export const markMfaChallengeStarted = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await recordMfaAudit(context.supabase, context.userId, "mfa_challenge");
    return { ok: true };
  });
