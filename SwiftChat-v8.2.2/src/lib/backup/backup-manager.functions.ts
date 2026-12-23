/**
 * Backup Management — enterprise backup, restore & scheduling engine.
 * Workspace-scoped, RLS enforced. Pluggable destinations (local,
 * S3, GCS, Azure Blob, R2, Wasabi, Backblaze, local) for future cloud
 * provider expansion.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { sbAny } from "@/lib/supabase/untyped";
import { BACKUP_ENGINE, BACKUP_RESTORE, requireBackupEngine, requireBackupRestore } from "./engine";
import { SUPPORTED_SCOPES } from "./archive";
import { nextCronRun, parseCron } from "./cron";
type SB = any;

/* -------------------------------------------------- types */

export type BackupScope = "database" | "storage" | "media" | "config" | "full";
export type BackupType = "full" | "incremental";
export type BackupDestination =
  "lovable_cloud" | "s3" | "gcs" | "azure_blob" | "r2" | "wasabi" | "backblaze" | "local";
export type BackupStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed"
  | "verifying"
  | "verified"
  | "restoring"
  | "restored"
  | "cancelled";

export type BackupJob = {
  id: string;
  workspace_id: string;
  schedule_id: string | null;
  parent_backup_id: string | null;
  scope: BackupScope;
  backup_type: BackupType;
  status: BackupStatus;
  trigger: string;
  destination: BackupDestination;
  destination_config: Record<string, any>;
  storage_path: string | null;
  size_bytes: number;
  compressed_size_bytes: number;
  is_encrypted: boolean;
  encryption_algorithm: string;
  encryption_key_id: string | null;
  checksum: string | null;
  verified: boolean;
  verified_at: string | null;
  verification_details: Record<string, any>;
  restore_point_lsn: string | null;
  point_in_time: string | null;
  manifest: Record<string, any>;
  error: string | null;
  started_at: string | null;
  completed_at: string | null;
  duration_ms: number | null;
  created_at: string;
};

export type BackupSchedule = {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  scope: BackupScope;
  backup_type: BackupType;
  cron_expression: string;
  timezone: string;
  retention_days: number;
  keep_last_n: number;
  destination: BackupDestination;
  destination_config: Record<string, any>;
  is_encrypted: boolean;
  notify_on_success: boolean;
  notify_on_failure: boolean;
  notify_emails: string[];
  is_active: boolean;
  last_run_at: string | null;
  last_status: BackupStatus | null;
  next_run_at: string | null;
  created_at: string;
};

/** Per-table counts from the restore engine (preview: missing/changed; run: inserted/updated/...). */
export type RestoreTableCounts = {
  in_backup: number;
  missing: number;
  changed: number;
  inserted: number;
  updated: number;
  failed: number;
  skipped: number;
  error: string | null;
};

export type RestorePreviewSummary = {
  backup_id?: string | null;
  backup_created_at?: string;
  scope?: string;
  /** missing: re-create deleted records. merge: also undo changes since the backup. */
  strategy?: "missing" | "merge";
  tables?: Record<string, RestoreTableCounts>;
  totals?: { missing: number; changed: number };
  /** Filled in after the restore ran. */
  result?: {
    tables: Record<string, RestoreTableCounts>;
    inserted: number;
    updated: number;
    failed: number;
    skipped: number;
  };
  safety_backup_id?: string | null;
  warnings?: string[];
};

export type RestoreOperation = {
  id: string;
  workspace_id: string;
  backup_id: string | null;
  restore_mode: "preview" | "in_place" | "new_workspace" | "point_in_time";
  point_in_time: string | null;
  status: BackupStatus;
  preview_summary: RestorePreviewSummary;
  affected_tables: string[];
  restored_rows: number;
  error: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
};

export type BackupNotification = {
  id: string;
  workspace_id: string;
  backup_id: string | null;
  schedule_id: string | null;
  severity: string;
  title: string;
  body: string | null;
  data: Record<string, any>;
  is_read: boolean;
  created_at: string;
};

export type BackupOverview = {
  generated_at: string;
  health_score: number;
  posture: "healthy" | "at-risk" | "critical";
  metrics: {
    total_backups: number;
    successful_last_30d: number;
    failed_last_30d: number;
    verified_backups: number;
    encrypted_backups: number;
    total_size_bytes: number;
    active_schedules: number;
    last_successful_at: string | null;
    hours_since_last_backup: number | null;
    restore_operations_30d: number;
  };
  scope_breakdown: Array<{ scope: BackupScope; count: number; total_size: number }>;
  destination_breakdown: Array<{ destination: BackupDestination; count: number }>;
  recent_jobs: BackupJob[];
  /** Whether anything on this deployment can actually produce / verify / restore a backup. */
  engine: {
    available: boolean;
    reason: string;
    restore_available: boolean;
    restore_reason: string;
  };
};

/* -------------------------------------------------- helpers */

async function getWorkspaceId(supabase: SB, userId: string): Promise<string | null> {
  // The workspace the caller is viewing — not an arbitrary membership row.
  const { resolveActiveWorkspaceId } = await import("@/lib/auth/active-workspace.server");
  return resolveActiveWorkspaceId(supabase, userId);
}

async function requireWorkspaceId(supabase: SB, userId: string): Promise<string> {
  const workspaceId = await getWorkspaceId(supabase, userId);
  if (!workspaceId) throw new Error("No workspace");
  return workspaceId;
}

function computeHealth(m: BackupOverview["metrics"]): {
  score: number;
  posture: BackupOverview["posture"];
} {
  let score = 100;
  if (m.total_backups === 0) return { score: 0, posture: "critical" };
  if (m.failed_last_30d > 0) score -= Math.min(30, m.failed_last_30d * 5);
  if (m.hours_since_last_backup !== null) {
    if (m.hours_since_last_backup > 72) score -= 30;
    else if (m.hours_since_last_backup > 48) score -= 15;
    else if (m.hours_since_last_backup > 24) score -= 5;
  }
  if (m.active_schedules === 0) score -= 20;
  const encRatio = m.total_backups > 0 ? m.encrypted_backups / m.total_backups : 1;
  if (encRatio < 0.9) score -= 15;
  const verRatio = m.total_backups > 0 ? m.verified_backups / m.total_backups : 0;
  if (verRatio < 0.5) score -= 10;
  score = Math.max(0, Math.min(100, score));
  const posture: BackupOverview["posture"] =
    score >= 80 ? "healthy" : score >= 50 ? "at-risk" : "critical";
  return { score, posture };
}

const ENGINE_INFO = {
  available: BACKUP_ENGINE.available,
  reason: BACKUP_ENGINE.reason,
  restore_available: BACKUP_RESTORE.available,
  restore_reason: BACKUP_RESTORE.reason,
};

/** Backups read every workspace table with the service role, so only owners/admins may run them. */
async function requireBackupAdmin(
  supabase: SB,
  workspaceId: string,
  userId: string,
): Promise<void> {
  const { data } = await supabase
    .from("workspace_members")
    .select("role, status")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  const m = data as { role?: string; status?: string } | null;
  if (!m || m.status !== "active" || !["owner", "admin"].includes(m.role ?? "")) {
    throw new Error("Only workspace owners and admins can manage backups.");
  }
}

async function serviceClient() {
  const { supabaseAdmin } = await import("@/lib/demo/admin-write-guard.server");
  return supabaseAdmin;
}

function assertSupportedScope(scope: string): void {
  if (!(SUPPORTED_SCOPES as string[]).includes(scope)) {
    throw new Error(
      "File and media backups aren't supported yet. Choose Full workspace, Database or Configuration.",
    );
  }
}

/* -------------------------------------------------- overview */

export const getBackupOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<BackupOverview> => {
    const { supabase, userId } = context;
    const now = new Date();
    const d30 = new Date(now.getTime() - 30 * 24 * 3600_000).toISOString();
    const workspaceId = await getWorkspaceId(supabase, userId);
    const empty: BackupOverview = {
      generated_at: now.toISOString(),
      health_score: 0,
      posture: "critical",
      metrics: {
        total_backups: 0,
        successful_last_30d: 0,
        failed_last_30d: 0,
        verified_backups: 0,
        encrypted_backups: 0,
        total_size_bytes: 0,
        active_schedules: 0,
        last_successful_at: null,
        hours_since_last_backup: null,
        restore_operations_30d: 0,
      },
      scope_breakdown: [],
      destination_breakdown: [],
      recent_jobs: [],
      engine: ENGINE_INFO,
    };
    if (!workspaceId) return empty;

    const { data: jobsData } = await supabase
      .from("backup_jobs")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(200);
    const jobs: BackupJob[] = (jobsData ?? []) as BackupJob[];

    const jobs30 = jobs.filter((j) => j.created_at >= d30);
    const success = jobs30.filter((j) => ["completed", "verified"].includes(j.status));
    const failed = jobs30.filter((j) => j.status === "failed");
    const verified = jobs.filter((j) => j.verified);
    const encrypted = jobs.filter((j) => j.is_encrypted);
    const totalSize = jobs.reduce((n, j) => n + (j.size_bytes ?? 0), 0);
    const lastSuccess = jobs.find((j) => ["completed", "verified"].includes(j.status));
    const hoursSince = lastSuccess?.completed_at
      ? Math.round((now.getTime() - new Date(lastSuccess.completed_at).getTime()) / 3600_000)
      : null;

    const { count: schedCount } = await supabase
      .from("backup_schedules")
      .select("*", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("is_active", true);
    // Previews are saved as "queued" operations; only restores that ran count.
    const { count: restoreCount } = await supabase
      .from("backup_restore_operations")
      .select("*", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .neq("status", "queued")
      .gte("created_at", d30);

    const scopeMap = new Map<BackupScope, { count: number; total_size: number }>();
    const destMap = new Map<BackupDestination, number>();
    for (const j of jobs) {
      const s = scopeMap.get(j.scope) ?? { count: 0, total_size: 0 };
      s.count += 1;
      s.total_size += j.size_bytes ?? 0;
      scopeMap.set(j.scope, s);
      destMap.set(j.destination, (destMap.get(j.destination) ?? 0) + 1);
    }

    const metrics = {
      total_backups: jobs.length,
      successful_last_30d: success.length,
      failed_last_30d: failed.length,
      verified_backups: verified.length,
      encrypted_backups: encrypted.length,
      total_size_bytes: totalSize,
      active_schedules: schedCount ?? 0,
      last_successful_at: lastSuccess?.completed_at ?? null,
      hours_since_last_backup: hoursSince,
      restore_operations_30d: restoreCount ?? 0,
    };
    const { score, posture } = computeHealth(metrics);

    return {
      generated_at: now.toISOString(),
      health_score: score,
      posture,
      metrics,
      scope_breakdown: Array.from(scopeMap.entries()).map(([scope, v]) => ({ scope, ...v })),
      destination_breakdown: Array.from(destMap.entries()).map(([destination, count]) => ({
        destination,
        count,
      })),
      recent_jobs: jobs.slice(0, 25),
      engine: ENGINE_INFO,
    };
  });

/* -------------------------------------------------- jobs */

export const listBackupJobs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<BackupJob[]> => {
    const { supabase, userId } = context;
    const workspaceId = await getWorkspaceId(supabase, userId);
    if (!workspaceId) return [];
    const { data } = await supabase
      .from("backup_jobs")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(200);
    return (data ?? []) as BackupJob[];
  });

const CreateBackupInput = z.object({
  scope: z.enum(["database", "storage", "media", "config", "full"]),
  backup_type: z.enum(["full", "incremental"]).default("full"),
  destination: z
    .enum(["s3", "gcs", "azure_blob", "r2", "wasabi", "backblaze", "local"])
    .default("local"),
  destination_config: z.record(z.string(), z.any()).default({}),
  is_encrypted: z.boolean().default(true),
  encryption_algorithm: z.string().default("AES-256-GCM"),
  parent_backup_id: z.string().uuid().nullable().optional(),
  schedule_id: z.string().uuid().nullable().optional(),
  trigger: z.string().default("manual"),
});

export const createBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => CreateBackupInput.parse(v))
  .handler(async ({ data, context }): Promise<BackupJob> => {
    requireBackupEngine("Creating a backup");
    assertSupportedScope(data.scope);
    const { supabase, userId } = context;
    const workspaceId = await requireWorkspaceId(supabase, userId);
    await requireBackupAdmin(supabase, workspaceId, userId);
    const now = new Date().toISOString();
    const { data: row, error } = await supabase
      .from("backup_jobs")
      .insert({
        workspace_id: workspaceId,
        scope: data.scope,
        // Every backup is a full snapshot stored in the built-in private bucket.
        backup_type: "full",
        destination: "local",
        destination_config: {},
        is_encrypted: true,
        encryption_algorithm: "AES-256 (at rest)",
        parent_backup_id: data.parent_backup_id ?? null,
        schedule_id: data.schedule_id ?? null,
        trigger: data.trigger,
        status: "queued",
        started_at: now,
        created_by: userId,
        manifest: { requested_at: now, scope: data.scope, type: "full" },
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    const { runBackupJob } = await import("./engine.server");
    const done = (await runBackupJob(await serviceClient(), row as BackupJob)) as BackupJob;
    if (done.status === "failed") throw new Error(done.error ?? "Backup failed.");
    return done;
  });

export const cancelBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const workspaceId = await requireWorkspaceId(supabase, userId);
    const { error } = await supabase
      .from("backup_jobs")
      .update({ status: "cancelled", completed_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("workspace_id", workspaceId)
      .in("status", ["queued", "running"]);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const deleteBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const workspaceId = await requireWorkspaceId(supabase, userId);
    const { data: job } = await supabase
      .from("backup_jobs")
      .select("storage_path")
      .eq("id", data.id)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (job?.storage_path) {
      await requireBackupAdmin(supabase, workspaceId, userId);
      const { removeBackupFile } = await import("./engine.server");
      await removeBackupFile(await serviceClient(), job.storage_path as string);
    }
    const { error } = await sbAny(supabase)
      .from("backup_jobs")
      .delete()
      .eq("id", data.id)
      .eq("workspace_id", workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const verifyBackup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }): Promise<BackupJob> => {
    // Re-reads the stored file: checksum, format, workspace and row counts.
    requireBackupEngine("Verifying a backup");
    const { supabase, userId } = context;
    const workspaceId = await requireWorkspaceId(supabase, userId);
    await requireBackupAdmin(supabase, workspaceId, userId);
    const { data: job, error } = await supabase
      .from("backup_jobs")
      .select("id, workspace_id, storage_path, checksum, manifest, status")
      .eq("id", data.id)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!job) throw new Error("Backup not found.");
    const { verifyBackupJob } = await import("./engine.server");
    return (await verifyBackupJob(await serviceClient(), job as BackupJob)) as BackupJob;
  });

/** A 5-minute signed link to download the backup file (.json.gz). */
export const getBackupDownloadUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }): Promise<{ url: string }> => {
    const { supabase, userId } = context;
    const workspaceId = await requireWorkspaceId(supabase, userId);
    await requireBackupAdmin(supabase, workspaceId, userId);
    const { data: job } = await supabase
      .from("backup_jobs")
      .select("storage_path, created_at, scope")
      .eq("id", data.id)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (!job?.storage_path) throw new Error("This backup has no file to download.");
    const stamp = String(job.created_at).slice(0, 16).replace(/[:T]/g, "-");
    const { backupDownloadUrl } = await import("./engine.server");
    const url = await backupDownloadUrl(
      await serviceClient(),
      job.storage_path as string,
      `backup-${job.scope}-${stamp}.json.gz`,
    );
    return { url };
  });

/* -------------------------------------------------- schedules */

export const listBackupSchedules = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<BackupSchedule[]> => {
    const { supabase, userId } = context;
    const workspaceId = await getWorkspaceId(supabase, userId);
    if (!workspaceId) return [];
    const { data } = await supabase
      .from("backup_schedules")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });
    return (data ?? []) as BackupSchedule[];
  });

const UpsertScheduleInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional().nullable(),
  scope: z.enum(["database", "storage", "media", "config", "full"]),
  backup_type: z.enum(["full", "incremental"]).default("full"),
  cron_expression: z.string().min(9).max(120),
  timezone: z.string().default("UTC"),
  retention_days: z.number().int().min(1).max(3650).default(30),
  keep_last_n: z.number().int().min(1).max(1000).default(30),
  destination: z
    .enum(["s3", "gcs", "azure_blob", "r2", "wasabi", "backblaze", "local"])
    .default("local"),
  destination_config: z.record(z.string(), z.any()).default({}),
  is_encrypted: z.boolean().default(true),
  notify_on_success: z.boolean().default(false),
  notify_on_failure: z.boolean().default(true),
  notify_emails: z.array(z.string().email()).default([]),
  is_active: z.boolean().default(true),
});

export const upsertBackupSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => UpsertScheduleInput.parse(v))
  .handler(async ({ data, context }): Promise<BackupSchedule> => {
    // Nothing runs schedules, and `destination_config` would store cloud
    // credentials in a plaintext column for a job that never executes.
    requireBackupEngine("Saving a backup schedule");
    assertSupportedScope(data.scope);
    if (!parseCron(data.cron_expression)) {
      throw new Error(
        'Invalid cron expression. Use 5 fields, for example "0 3 * * *" (daily at 03:00).',
      );
    }
    const { supabase, userId } = context;
    const workspaceId = await requireWorkspaceId(supabase, userId);
    await requireBackupAdmin(supabase, workspaceId, userId);
    const { id, ...fields } = data;
    const basePayload: any = {
      ...fields,
      backup_type: "full",
      destination: "local",
      destination_config: {},
      is_encrypted: true,
      next_run_at: nextCronRun(data.cron_expression, data.timezone)?.toISOString() ?? null,
    };
    if (id) {
      const { data: row, error } = await supabase
        .from("backup_schedules")
        .update(basePayload)
        .eq("id", id)
        .eq("workspace_id", workspaceId)
        .select("*")
        .single();
      if (error) throw new Error(error.message);
      return row as BackupSchedule;
    }
    const { data: row, error } = await supabase
      .from("backup_schedules")
      .insert({
        workspace_id: workspaceId,
        created_by: userId,
        ...basePayload,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return row as BackupSchedule;
  });

export const deleteBackupSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const workspaceId = await requireWorkspaceId(supabase, userId);
    const { error } = await sbAny(supabase)
      .from("backup_schedules")
      .delete()
      .eq("id", data.id)
      .eq("workspace_id", workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const toggleBackupSchedule = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid(), is_active: z.boolean() }).parse(v))
  .handler(async ({ data, context }) => {
    // Pausing is always safe; ACTIVATING a schedule that nothing will run is not.
    if (data.is_active) requireBackupEngine("Activating a backup schedule");
    const { supabase, userId } = context;
    const workspaceId = await requireWorkspaceId(supabase, userId);
    await requireBackupAdmin(supabase, workspaceId, userId);
    const patch: Record<string, unknown> = { is_active: data.is_active };
    if (data.is_active) {
      const { data: s } = await supabase
        .from("backup_schedules")
        .select("cron_expression, timezone")
        .eq("id", data.id)
        .eq("workspace_id", workspaceId)
        .maybeSingle();
      if (s) patch.next_run_at = nextCronRun(s.cron_expression, s.timezone)?.toISOString() ?? null;
    }
    const { error } = await supabase
      .from("backup_schedules")
      .update(patch)
      .eq("id", data.id)
      .eq("workspace_id", workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/* -------------------------------------------------- restore */

export const listRestoreOperations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<RestoreOperation[]> => {
    const { supabase, userId } = context;
    const workspaceId = await getWorkspaceId(supabase, userId);
    if (!workspaceId) return [];
    // Restores that ran (or are running). Previews stay "queued" and aren't history.
    const { data } = await supabase
      .from("backup_restore_operations")
      .select("*")
      .eq("workspace_id", workspaceId)
      .neq("status", "queued")
      .order("created_at", { ascending: false })
      .limit(100);
    return (data ?? []) as RestoreOperation[];
  });

const RestoreInput = z.object({
  backup_id: z.string().uuid(),
  strategy: z.enum(["missing", "merge"]).default("missing"),
});

type RestorableJob = {
  id: string;
  workspace_id: string;
  scope: BackupScope;
  status: BackupStatus;
  storage_path: string | null;
  checksum: string | null;
};

async function loadRestorableBackup(
  supabase: SB,
  workspaceId: string,
  backupId: string,
): Promise<RestorableJob> {
  const { data: job, error } = await supabase
    .from("backup_jobs")
    .select("id, workspace_id, scope, status, storage_path, checksum")
    .eq("id", backupId)
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!job) throw new Error("Backup not found.");
  if (!["completed", "verified"].includes(job.status) || !job.storage_path) {
    throw new Error("Only completed backups can be restored.");
  }
  return job as RestorableJob;
}

/**
 * Dry run: reads the backup file and counts, per table, the records that would
 * be re-created (deleted since the backup) and, for "merge", the records that
 * would be set back. Saves the preview as a queued restore operation.
 */
export const previewRestore = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => RestoreInput.parse(v))
  .handler(async ({ data, context }): Promise<RestoreOperation> => {
    requireBackupRestore("Previewing a restore");
    const { supabase, userId } = context;
    const workspaceId = await requireWorkspaceId(supabase, userId);
    await requireBackupAdmin(supabase, workspaceId, userId);
    const job = await loadRestorableBackup(supabase, workspaceId, data.backup_id);

    const { restoreFromBackup } = await import("./engine.server");
    const dry = await restoreFromBackup(await serviceClient(), {
      job,
      strategy: data.strategy,
      dryRun: true,
    });
    const tables = dry.tables as Record<string, RestoreTableCounts>;
    const counts = Object.values(tables);
    const totals = {
      missing: counts.reduce((a, c) => a + Number(c.missing || 0), 0),
      changed: counts.reduce((a, c) => a + Number(c.changed || 0), 0),
    };
    const affected = Object.entries(tables)
      .filter(([, c]) => c.missing > 0 || (data.strategy === "merge" && c.changed > 0))
      .map(([table]) => table);

    const summary: RestorePreviewSummary = {
      backup_id: job.id,
      backup_created_at: dry.backup_created_at,
      scope: dry.scope,
      strategy: data.strategy,
      tables,
      totals,
      warnings: Object.keys(dry.skipped_tables ?? {}).length
        ? [`Not restored: ${Object.keys(dry.skipped_tables).join(", ")}`]
        : [],
    };

    const { data: op, error } = await supabase
      .from("backup_restore_operations")
      .insert({
        workspace_id: workspaceId,
        backup_id: job.id,
        restore_mode: "in_place",
        status: "queued",
        preview_summary: summary,
        affected_tables: affected,
        created_by: userId,
      })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return op as RestoreOperation;
  });

/**
 * Runs a previewed restore: takes a safety backup of the current data first,
 * then writes the backup back in one database transaction. Records created
 * after the backup are kept.
 */
export const executeRestore = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) =>
    z
      .object({
        operation_id: z.string().uuid(),
        confirm: z.literal(true),
        tables: z.array(z.string().max(64)).max(100).optional(),
      })
      .parse(v),
  )
  .handler(async ({ data, context }): Promise<RestoreOperation> => {
    requireBackupRestore("Restoring a backup");
    const { supabase, userId } = context;
    const workspaceId = await requireWorkspaceId(supabase, userId);
    await requireBackupAdmin(supabase, workspaceId, userId);

    const { data: queued, error: opErr } = await supabase
      .from("backup_restore_operations")
      .select("*")
      .eq("id", data.operation_id)
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (opErr) throw new Error(opErr.message);
    if (!queued) throw new Error("Restore preview not found.");
    if (queued.status !== "queued" || !queued.backup_id) {
      throw new Error("This restore already ran. Generate a new preview.");
    }
    const preview = (queued.preview_summary ?? {}) as RestorePreviewSummary;
    const strategy = preview.strategy ?? "missing";
    const allowed = new Set<string>(queued.affected_tables ?? []);
    const tables = (data.tables?.length ? data.tables : [...allowed]).filter((t) => allowed.has(t));
    if (!tables.length) throw new Error("Nothing to restore: choose at least one table.");

    const job = await loadRestorableBackup(supabase, workspaceId, queued.backup_id);
    const admin = await serviceClient();
    const db = sbAny(admin);

    // Claim it, so a double click can't run it twice.
    const startedAt = new Date().toISOString();
    const { data: claimed } = await db
      .from("backup_restore_operations")
      .update({ status: "restoring", started_at: startedAt, affected_tables: tables })
      .eq("id", queued.id)
      .eq("workspace_id", workspaceId)
      .eq("status", "queued")
      .select("id");
    if (!claimed?.length) throw new Error("This restore already started.");

    const finish = async (patch: Record<string, unknown>) => {
      const { data: row } = await db
        .from("backup_restore_operations")
        .update({ ...patch, completed_at: new Date().toISOString() })
        .eq("id", queued.id)
        .eq("workspace_id", workspaceId)
        .select("*")
        .single();
      return row as RestoreOperation;
    };

    const { runBackupJob, restoreFromBackup } = await import("./engine.server");

    // 1. Safety backup of the data as it is now, so this restore can be undone.
    const { data: safetyRow, error: safetyErr } = await db
      .from("backup_jobs")
      .insert({
        workspace_id: workspaceId,
        scope: job.scope,
        backup_type: "full",
        destination: "local",
        destination_config: {},
        is_encrypted: true,
        encryption_algorithm: "AES-256 (at rest)",
        trigger: "pre_restore",
        status: "queued",
        started_at: startedAt,
        created_by: userId,
        manifest: { requested_at: startedAt, scope: job.scope, before_restore: queued.id },
      })
      .select("id, workspace_id, scope")
      .single();
    const safety = safetyErr
      ? { status: "failed", error: safetyErr.message }
      : await runBackupJob(admin, safetyRow as { id: string; workspace_id: string; scope: string });
    if (safety.status !== "completed") {
      const msg = `Restore stopped: the safety backup failed (${String(safety.error ?? "unknown error")}).`;
      await finish({ status: "failed", error: msg });
      throw new Error(msg);
    }

    // 2. The restore itself, all-or-nothing.
    try {
      const run = await restoreFromBackup(admin, { job, strategy, dryRun: false, tables });
      const rows = Object.values(run.tables) as RestoreTableCounts[];
      const sum = (k: keyof RestoreTableCounts) => rows.reduce((a, r) => a + Number(r[k] || 0), 0);
      const result = {
        tables: run.tables as Record<string, RestoreTableCounts>,
        inserted: sum("inserted"),
        updated: sum("updated"),
        failed: sum("failed"),
        skipped: sum("skipped"),
      };
      const done = await finish({
        status: "restored",
        restored_rows: result.inserted + result.updated,
        preview_summary: { ...preview, result, safety_backup_id: safetyRow?.id ?? null },
        error: result.failed
          ? `${result.failed} record(s) couldn't be restored: ${rows.find((r) => r.error)?.error ?? ""}`
          : null,
      });
      await db.from("backup_notifications").insert({
        workspace_id: workspaceId,
        backup_id: job.id,
        severity: result.failed ? "warning" : "info",
        title: `Restore finished: ${result.inserted} brought back, ${result.updated} set back`,
        body: result.failed ? `${result.failed} record(s) couldn't be restored.` : null,
        data: { restore_id: queued.id, safety_backup_id: safetyRow?.id ?? null },
      });
      return done;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await finish({ status: "failed", error: `Nothing was changed: ${msg}` });
      throw new Error(`Restore failed, nothing was changed: ${msg}`);
    }
  });

/* -------------------------------------------------- notifications */

export const listBackupNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<BackupNotification[]> => {
    const { supabase, userId } = context;
    const workspaceId = await getWorkspaceId(supabase, userId);
    if (!workspaceId) return [];
    const { data } = await supabase
      .from("backup_notifications")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(50);
    return (data ?? []) as BackupNotification[];
  });

export const markNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((v) => z.object({ id: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const workspaceId = await requireWorkspaceId(supabase, userId);
    const { error } = await sbAny(supabase)
      .from("backup_notifications")
      .update({ is_read: true })
      .eq("id", data.id)
      .eq("workspace_id", workspaceId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
