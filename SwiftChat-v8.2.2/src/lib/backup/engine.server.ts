/**
 * Backup engine (server-only).
 *
 * A backup is a gzip JSON snapshot of one workspace's tables (see archive.ts),
 * stored in the private `workspace-backups` Storage bucket (encrypted at rest by
 * the storage provider) and downloadable through short-lived signed URLs.
 *
 * Data is read with one database call (`backup_workspace_snapshot`, migration
 * 20261129130000). If that function isn't installed yet, it falls back to one
 * request per table page — fine on Node hosts, but Cloudflare Workers Free
 * allows only 50 requests per invocation, so large workspaces need the migration.
 *
 * Restore (restoreFromBackup) writes a backup back into its own workspace in
 * one transaction: it re-creates deleted records and, in "merge" mode, undoes
 * changes made since the backup. It never deletes newer records.
 *
 * Runs with the service-role client: callers must check that the user is an
 * owner/admin of the workspace first. Every query is scoped by workspace_id.
 */
import { sbAny, type UntypedClient } from "@/lib/supabase/untyped";
import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  CONFIG_TABLES,
  DATA_TABLES,
  checkArchive,
  isKnownBackupFormat,
  gunzipText,
  gzipText,
  sha256Hex,
  tablesForScope,
  type BackupArchive,
} from "./archive";
import { nextCronRun } from "./cron";

export const BACKUP_BUCKET = "workspace-backups";
const PAGE_SIZE = 1000;
/** A job still "running" after this long was cut off (request timeout, deploy, crash). */
const STALE_RUNNING_MS = 15 * 60_000;

type JobRef = { id: string; workspace_id: string; scope: string };
type Snapshot = {
  tables: Record<string, unknown[]>;
  counts: Record<string, number>;
  skipped: string[];
  method: "rpc" | "per-table";
};

function onCloudflareWorkers(): boolean {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
}

function requestBudget(): number {
  const fromEnv = Number(process.env.BACKUP_MAX_REQUESTS);
  if (Number.isFinite(fromEnv) && fromEnv > 0) return fromEnv;
  return onCloudflareWorkers() ? 40 : 5000;
}

function isMissingFunction(err: { code?: string; message?: string } | null): boolean {
  return (
    !!err && (err.code === "PGRST202" || /could not find the function/i.test(err.message ?? ""))
  );
}

function isMissingTable(err: { code?: string; message?: string } | null): boolean {
  return (
    !!err &&
    (err.code === "42P01" || err.code === "PGRST205" || /does not exist/i.test(err.message ?? ""))
  );
}

async function snapshotWorkspace(
  db: UntypedClient,
  workspaceId: string,
  tables: string[],
): Promise<Snapshot> {
  const rpc = await db.rpc("backup_workspace_snapshot", {
    _workspace_id: workspaceId,
    _tables: tables,
  });
  if (!rpc.error && rpc.data) {
    const d = rpc.data as Omit<Snapshot, "method"> & { truncated?: string[] };
    if (d.truncated?.length) {
      throw new Error(
        `Too large to back up in one file: ${d.truncated.join(", ")} (over 200,000 records each).`,
      );
    }
    return {
      tables: d.tables ?? {},
      counts: d.counts ?? {},
      skipped: d.skipped ?? [],
      method: "rpc",
    };
  }
  if (rpc.error && !isMissingFunction(rpc.error)) throw new Error(rpc.error.message);

  // Fallback: page through each table.
  let budget = requestBudget();
  const out: Snapshot = { tables: {}, counts: {}, skipped: [], method: "per-table" };
  for (const table of tables) {
    const rows: unknown[] = [];
    let ordered = true;
    for (let from = 0; ; from += PAGE_SIZE) {
      if (--budget < 0) {
        throw new Error(
          "This workspace needs more database requests than this hosting plan allows in one run " +
            "(Cloudflare Workers Free: 50). Apply the backup migration " +
            "(supabase/migrations/20261129130000_backup_workspace_snapshot.sql) so a backup is a single database call.",
        );
      }
      let q = db.from(table).select("*").eq("workspace_id", workspaceId);
      if (ordered) q = q.order("id");
      const { data, error } = await q.range(from, from + PAGE_SIZE - 1);
      if (error && ordered && error.code === "42703") {
        ordered = false; // table has no `id` column
        from -= PAGE_SIZE;
        continue;
      }
      if (error) {
        if (isMissingTable(error)) {
          out.skipped.push(table);
          break;
        }
        throw new Error(`${table}: ${error.message}`);
      }
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE_SIZE) break;
    }
    if (!out.skipped.includes(table)) {
      out.tables[table] = rows;
      out.counts[table] = rows.length;
    }
  }
  return out;
}

async function uploadBackup(db: UntypedClient, path: string, bytes: Uint8Array): Promise<void> {
  const put = () =>
    db.storage.from(BACKUP_BUCKET).upload(path, bytes, {
      contentType: "application/gzip",
      upsert: true,
    });
  let { error } = await put();
  if (error && /bucket not found/i.test(error.message)) {
    const created = await db.storage.createBucket(BACKUP_BUCKET, { public: false });
    if (created.error && !/already exists/i.test(created.error.message)) {
      throw new Error(created.error.message);
    }
    ({ error } = await put());
  }
  if (error) throw new Error(`Upload failed: ${error.message}`);
}

/** Produces the backup file for a job row and records the result. Never throws. */
export async function runBackupJob(admin: unknown, job: JobRef): Promise<Record<string, unknown>> {
  const db = sbAny(admin);
  const started = Date.now();
  await db
    .from("backup_jobs")
    .update({ status: "running", started_at: new Date(started).toISOString(), error: null })
    .eq("id", job.id)
    .eq("workspace_id", job.workspace_id);

  let patch: Record<string, unknown>;
  try {
    const tables = tablesForScope(job.scope);
    if (!tables) {
      throw new Error(
        "File and media backups aren't supported yet. Choose Full workspace, Database or Configuration.",
      );
    }
    const snap = await snapshotWorkspace(db, job.workspace_id, tables);
    const createdAt = new Date().toISOString();
    const archive: BackupArchive = {
      format: BACKUP_FORMAT,
      version: BACKUP_FORMAT_VERSION,
      created_at: createdAt,
      workspace_id: job.workspace_id,
      scope: job.scope,
      counts: snap.counts,
      skipped: snap.skipped,
      tables: snap.tables,
    };
    const json = JSON.stringify(archive);
    const gz = await gzipText(json);
    const checksum = await sha256Hex(gz);
    const path = `${job.workspace_id}/${job.id}.json.gz`;
    await uploadBackup(db, path, gz);
    const totalRows = Object.values(snap.counts).reduce((a, b) => a + b, 0);
    patch = {
      status: "completed",
      storage_path: path,
      size_bytes: new TextEncoder().encode(json).byteLength,
      compressed_size_bytes: gz.byteLength,
      checksum,
      is_encrypted: true,
      encryption_algorithm: "AES-256 (at rest)",
      manifest: {
        format: BACKUP_FORMAT,
        version: BACKUP_FORMAT_VERSION,
        bucket: BACKUP_BUCKET,
        method: snap.method,
        tables: snap.counts,
        total_rows: totalRows,
        skipped: snap.skipped,
      },
      error: null,
    };
  } catch (err) {
    patch = { status: "failed", error: err instanceof Error ? err.message : String(err) };
  }
  const finished = Date.now();
  const { data } = await db
    .from("backup_jobs")
    .update({
      ...patch,
      completed_at: new Date(finished).toISOString(),
      duration_ms: finished - started,
    })
    .eq("id", job.id)
    .eq("workspace_id", job.workspace_id)
    .select("*")
    .single();
  return (data ?? { ...job, ...patch }) as Record<string, unknown>;
}

/** Re-reads the stored file: checksum, format, workspace and per-table row counts. */
export async function verifyBackupJob(
  admin: unknown,
  job: {
    id: string;
    workspace_id: string;
    storage_path: string | null;
    checksum: string | null;
    manifest: Record<string, unknown> | null;
  },
): Promise<Record<string, unknown>> {
  const db = sbAny(admin);
  if (!job.storage_path) throw new Error("This backup has no stored file to verify.");
  const { data: blob, error } = await db.storage.from(BACKUP_BUCKET).download(job.storage_path);
  if (error || !blob)
    throw new Error(`Couldn't read the backup file: ${error?.message ?? "not found"}`);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const checksum_ok = !!job.checksum && (await sha256Hex(bytes)) === job.checksum;
  let archive: Partial<BackupArchive> | null = null;
  try {
    archive = JSON.parse(await gunzipText(bytes)) as Partial<BackupArchive>;
  } catch {
    archive = null;
  }
  const check = checkArchive(archive, {
    workspace_id: job.workspace_id,
    counts: ((job.manifest ?? {}).tables as Record<string, number>) ?? {},
  });
  const ok = checksum_ok && check.format_ok && check.workspace_ok && check.manifest_ok;
  const now = new Date().toISOString();
  const details = { checksum_ok, ...check, restorable: ok, verified_at: now };
  const { data, error: upErr } = await db
    .from("backup_jobs")
    .update({
      verified: ok,
      verified_at: ok ? now : null,
      status: ok ? "verified" : "completed",
      verification_details: details,
    })
    .eq("id", job.id)
    .eq("workspace_id", job.workspace_id)
    .select("*")
    .single();
  if (upErr) throw new Error(upErr.message);
  if (!ok) {
    throw new Error(
      `Verification failed: ${[
        !checksum_ok && "checksum mismatch",
        !check.format_ok && "unknown file format",
        !check.workspace_ok && "file belongs to another workspace",
        ...check.mismatches,
      ]
        .filter(Boolean)
        .join("; ")}`,
    );
  }
  return data as Record<string, unknown>;
}

/* -------------------------------------------------- restore */

/** missing: re-create deleted records only. merge: also undo changes made since the backup. */
export type RestoreStrategy = "missing" | "merge";

export type RestoreTableResult = {
  in_backup: number;
  missing: number;
  changed: number;
  inserted: number;
  updated: number;
  failed: number;
  skipped: number;
  error: string | null;
};

export type RestoreResult = {
  mode: RestoreStrategy;
  dry_run: boolean;
  order: string[];
  tables: Record<string, RestoreTableResult>;
  skipped_tables: Record<string, string>;
};

/** Tables a restore may write: never more than the backup engine itself reads. */
const RESTORABLE_TABLES = new Set<string>([...CONFIG_TABLES, ...DATA_TABLES]);

/**
 * Reads a stored backup file and checks it before anything is restored from it:
 * same checksum as when it was written, known format, same workspace.
 */
export async function loadBackupArchive(
  admin: unknown,
  job: { workspace_id: string; storage_path: string | null; checksum: string | null },
): Promise<BackupArchive> {
  const db = sbAny(admin);
  if (!job.storage_path) throw new Error("This backup has no stored file.");
  const { data: blob, error } = await db.storage.from(BACKUP_BUCKET).download(job.storage_path);
  if (error || !blob)
    throw new Error(`Couldn't read the backup file: ${error?.message ?? "not found"}`);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  if (!job.checksum || (await sha256Hex(bytes)) !== job.checksum) {
    throw new Error("The backup file doesn't match its checksum, so it won't be restored.");
  }
  let archive: Partial<BackupArchive> | null = null;
  try {
    archive = JSON.parse(await gunzipText(bytes)) as Partial<BackupArchive>;
  } catch {
    archive = null;
  }
  if (!isKnownBackupFormat(archive)) {
    throw new Error("Unknown backup file format.");
  }
  if (archive.workspace_id !== job.workspace_id) {
    throw new Error("This backup belongs to another workspace.");
  }
  return archive as BackupArchive;
}

/**
 * Previews (dryRun) or runs a restore of a backup into its own workspace, in
 * one database transaction (restore_workspace_snapshot, migration
 * 20261129150000). Records created after the backup are never deleted.
 */
export async function restoreFromBackup(
  admin: unknown,
  args: {
    job: { workspace_id: string; storage_path: string | null; checksum: string | null };
    strategy: RestoreStrategy;
    dryRun: boolean;
    tables?: string[] | null;
  },
): Promise<RestoreResult & { backup_created_at: string; scope: string }> {
  const db = sbAny(admin);
  const archive = await loadBackupArchive(admin, args.job);
  const only = args.tables?.length ? new Set(args.tables) : null;
  const payload: Record<string, unknown[]> = {};
  for (const [table, rows] of Object.entries(archive.tables ?? {})) {
    if (!RESTORABLE_TABLES.has(table) || (only && !only.has(table)) || !Array.isArray(rows)) {
      continue;
    }
    payload[table] = rows;
  }
  const { data, error } = await db.rpc("restore_workspace_snapshot", {
    _workspace_id: args.job.workspace_id,
    _tables: payload,
    _mode: args.strategy,
    _dry_run: args.dryRun,
  });
  if (error) {
    if (isMissingFunction(error)) {
      throw new Error(
        "Restore needs a database update: apply supabase/migrations/20261129150000_backup_restore.sql.",
      );
    }
    throw new Error(error.message);
  }
  return {
    ...(data as RestoreResult),
    backup_created_at: archive.created_at,
    scope: archive.scope,
  };
}

export async function removeBackupFile(admin: unknown, path: string | null): Promise<void> {
  if (!path) return;
  await sbAny(admin).storage.from(BACKUP_BUCKET).remove([path]);
}

export async function backupDownloadUrl(
  admin: unknown,
  path: string,
  fileName: string,
): Promise<string> {
  const { data, error } = await sbAny(admin)
    .storage.from(BACKUP_BUCKET)
    .createSignedUrl(path, 300, { download: fileName });
  if (error || !data?.signedUrl)
    throw new Error(error?.message ?? "Couldn't create a download link.");
  return data.signedUrl;
}

type ScheduleRow = {
  id: string;
  workspace_id: string;
  name: string;
  scope: string;
  cron_expression: string;
  timezone: string;
  retention_days: number;
  keep_last_n: number;
  notify_on_success: boolean;
  notify_on_failure: boolean;
  next_run_at: string | null;
  created_by: string | null;
};

/** Deletes a schedule's backups beyond keep_last_n or older than retention_days. */
async function applyRetention(admin: unknown, s: ScheduleRow): Promise<number> {
  const db = sbAny(admin);
  const { data } = await db
    .from("backup_jobs")
    .select("id, storage_path, created_at")
    .eq("workspace_id", s.workspace_id)
    .eq("schedule_id", s.id)
    .in("status", ["completed", "verified", "failed"])
    .order("created_at", { ascending: false })
    .limit(500);
  const cutoff = Date.now() - s.retention_days * 86_400_000;
  const old = (
    (data ?? []) as Array<{ id: string; storage_path: string | null; created_at: string }>
  ).filter((j, i) => i >= s.keep_last_n || new Date(j.created_at).getTime() < cutoff);
  if (!old.length) return 0;
  const paths = old.map((j) => j.storage_path).filter((p): p is string => !!p);
  if (paths.length) await db.storage.from(BACKUP_BUCKET).remove(paths);
  await db
    .from("backup_jobs")
    .delete()
    .eq("workspace_id", s.workspace_id)
    .in(
      "id",
      old.map((j) => j.id),
    );
  return old.length;
}

/**
 * Runs due schedules. Called by pg_cron every 5 minutes when one is due
 * (/api/public/hooks/process-backups). Each schedule is claimed by moving
 * next_run_at forward first, so overlapping ticks never run it twice.
 */
export async function processDueBackupSchedules(
  admin: unknown,
  limit = 2,
): Promise<{ ran: number; failed: number; pruned: number }> {
  const db = sbAny(admin);
  const nowIso = new Date().toISOString();

  await db
    .from("backup_jobs")
    .update({ status: "failed", error: "Interrupted before it finished.", completed_at: nowIso })
    .eq("status", "running")
    .lt("started_at", new Date(Date.now() - STALE_RUNNING_MS).toISOString());

  const { data: due } = await db
    .from("backup_schedules")
    .select("*")
    .eq("is_active", true)
    .lte("next_run_at", nowIso)
    .order("next_run_at", { ascending: true })
    .limit(limit);

  let ran = 0;
  let failed = 0;
  let pruned = 0;
  for (const s of (due ?? []) as ScheduleRow[]) {
    const next = nextCronRun(s.cron_expression, s.timezone);
    const { data: claimed } = await db
      .from("backup_schedules")
      .update({ next_run_at: next?.toISOString() ?? null, last_run_at: nowIso })
      .eq("id", s.id)
      .eq("next_run_at", s.next_run_at)
      .select("id");
    if (!claimed?.length) continue;

    const { data: job, error } = await db
      .from("backup_jobs")
      .insert({
        workspace_id: s.workspace_id,
        schedule_id: s.id,
        scope: s.scope,
        backup_type: "full",
        destination: "local",
        is_encrypted: true,
        trigger: "schedule",
        status: "queued",
        created_by: s.created_by,
        manifest: { requested_at: nowIso, scope: s.scope, schedule: s.name },
      })
      .select("id, workspace_id, scope")
      .single();
    if (error || !job) {
      failed++;
      continue;
    }
    const result = await runBackupJob(admin, job as JobRef);
    const ok = result.status === "completed";
    ran++;
    if (!ok) failed++;
    await db.from("backup_schedules").update({ last_status: result.status }).eq("id", s.id);
    if ((ok && s.notify_on_success) || (!ok && s.notify_on_failure)) {
      await db.from("backup_notifications").insert({
        workspace_id: s.workspace_id,
        backup_id: job.id,
        schedule_id: s.id,
        severity: ok ? "info" : "critical",
        title: ok ? `Scheduled backup completed: ${s.name}` : `Scheduled backup failed: ${s.name}`,
        body: ok ? null : String(result.error ?? ""),
        data: { status: result.status },
      });
    }
    if (ok) pruned += await applyRetention(admin, s);
  }
  return { ran, failed, pruned };
}
