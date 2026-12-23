/**
 * Workspace backup file format. A backup is one gzip-compressed JSON document:
 *
 *   { format: "swiftchat-workspace-backup", version: 1, created_at, workspace_id, scope,
 *     counts: { <table>: rows }, skipped: [<table>], tables: { <table>: [row, …] } }
 *
 * Pure web APIs (CompressionStream, WebCrypto), so it runs on Node, Cloudflare
 * Workers and in tests.
 */
import type { BackupScope } from "./backup-manager.functions";

export const BACKUP_FORMAT = "swiftchat-workspace-backup";
export const BACKUP_FORMAT_VERSION = 1;
/** Format name written before the WACRM → SwiftChat rename; such files still restore. */
export const LEGACY_BACKUP_FORMATS = ["wacrm-workspace-backup"] as const;

/** Whether a decoded file is a workspace backup this code can read. */
export function isKnownBackupFormat(
  archive: { format?: unknown; version?: unknown } | null,
): boolean {
  const format = archive?.format;
  const known =
    format === BACKUP_FORMAT || (LEGACY_BACKUP_FORMATS as readonly unknown[]).includes(format);
  return known && archive?.version === BACKUP_FORMAT_VERSION;
}

/** Workspace settings and building blocks: small tables. */
export const CONFIG_TABLES = [
  "settings",
  "business_hours",
  "departments",
  "department_members",
  "assignment_rules",
  "sla_policies",
  "custom_field_definitions",
  "deal_pipelines",
  "deal_stages",
  "crm_tags",
  "conversation_labels",
  "message_templates",
  "quick_replies",
  "wa_templates",
  "inboxes",
  "booking_event_types",
  "booking_availability_schedules",
  "booking_pages",
  "automations",
  "chatbots",
] as const;

/**
 * Customer and business records. Credentials (channel/email accounts, API
 * tokens, webhook secrets) are deliberately not included.
 */
export const DATA_TABLES = [
  "contacts",
  "companies",
  "leads",
  "deals",
  "deal_line_items",
  "activities",
  "notes",
  "tasks",
  "crm_tag_assignments",
  "crm_segments",
  "contact_lists",
  "phonebooks",
  "phonebook_contacts",
  "conversations",
  "messages",
  "conversation_notes",
  "conversation_label_assignments",
  "products",
  "product_categories",
  "product_variants",
  "quotes",
  "quote_line_items",
  "invoices",
  "invoice_line_items",
  "payments",
  "campaigns",
  "campaign_templates",
  "booking_appointments",
  "kb_categories",
  "kb_articles",
] as const;

/** Scopes the engine can back up. Files and media aren't supported yet. */
export const SUPPORTED_SCOPES: BackupScope[] = ["full", "database", "config"];

export function tablesForScope(scope: BackupScope | string): string[] | null {
  if (scope === "config") return [...CONFIG_TABLES];
  if (scope === "database") return [...DATA_TABLES];
  if (scope === "full") return [...CONFIG_TABLES, ...DATA_TABLES];
  return null;
}

export type BackupArchive = {
  format: typeof BACKUP_FORMAT | (typeof LEGACY_BACKUP_FORMATS)[number];
  version: number;
  created_at: string;
  workspace_id: string;
  scope: string;
  counts: Record<string, number>;
  skipped: string[];
  tables: Record<string, unknown[]>;
};

function bytesToStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

async function streamToBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export async function gzipText(text: string): Promise<Uint8Array> {
  const source = bytesToStream(new TextEncoder().encode(text));
  return streamToBytes(source.pipeThrough(new CompressionStream("gzip")));
}

export async function gunzipText(bytes: Uint8Array): Promise<string> {
  const out = await streamToBytes(
    bytesToStream(bytes).pipeThrough(new DecompressionStream("gzip")),
  );
  return new TextDecoder().decode(out);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export type ArchiveCheck = {
  format_ok: boolean;
  workspace_ok: boolean;
  manifest_ok: boolean;
  tables_checked: number;
  rows_checked: number;
  mismatches: string[];
};

/** Compares a decoded archive with the manifest recorded when it was written. */
export function checkArchive(
  archive: Partial<BackupArchive> | null,
  expected: { workspace_id: string; counts: Record<string, number> },
): ArchiveCheck {
  const mismatches: string[] = [];
  const format_ok = isKnownBackupFormat(archive);
  const workspace_ok = archive?.workspace_id === expected.workspace_id;
  let rows_checked = 0;
  let tables_checked = 0;
  for (const [table, count] of Object.entries(expected.counts ?? {})) {
    const rows = archive?.tables?.[table];
    tables_checked++;
    const actual = Array.isArray(rows) ? rows.length : -1;
    rows_checked += Math.max(0, actual);
    if (actual !== count) mismatches.push(`${table}: expected ${count}, found ${actual}`);
  }
  return {
    format_ok,
    workspace_ok,
    manifest_ok: mismatches.length === 0,
    tables_checked,
    rows_checked,
    mismatches,
  };
}
