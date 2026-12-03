/**
 * Table allow-list for `action.database.update`.
 *
 * The node lets a workflow author write to a platform table from JSON. That is
 * a powerful primitive, so the surface is deliberately closed:
 *
 *   * only the tables listed here can be written, all of them CRM tables that
 *     are already scoped by `workspace_id`;
 *   * `workspace_id` is always injected from the run, never taken from the
 *     node's config, so a graph cannot reach another tenant's rows;
 *   * `id`, `workspace_id` and `created_at` cannot be overwritten;
 *   * an empty match condition is refused — otherwise the node would rewrite
 *     the whole table.
 *
 * Kept as a pure module so the guards are unit-testable without a database.
 */

export interface WritableTableSpec {
  /** Table name as it appears in the database. */
  name: string;
  /** Human label for error messages. */
  label: string;
  /** Whether the table has an `updated_at` column to bump on write. */
  hasUpdatedAt: boolean;
}

export const WRITABLE_TABLES: WritableTableSpec[] = [
  { name: "contacts", label: "Contacts", hasUpdatedAt: true },
  { name: "companies", label: "Companies", hasUpdatedAt: true },
  { name: "deals", label: "Deals", hasUpdatedAt: true },
  { name: "leads", label: "Leads", hasUpdatedAt: true },
  { name: "tasks", label: "Tasks", hasUpdatedAt: true },
  { name: "conversations", label: "Conversations", hasUpdatedAt: true },
];

/** Columns a graph may never set, whatever the config says. */
export const PROTECTED_COLUMNS = ["id", "workspace_id", "created_at"] as const;

export function writableTable(name: unknown): WritableTableSpec | null {
  const key = String(name ?? "").trim().toLowerCase();
  return WRITABLE_TABLES.find((t) => t.name === key) ?? null;
}

export function writableTableNames(): string[] {
  return WRITABLE_TABLES.map((t) => t.name);
}

export type DatabaseUpdatePlan =
  | { ok: true; table: WritableTableSpec; match: Record<string, unknown>; values: Record<string, unknown> }
  | { ok: false; error: string };

function asObject(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

/**
 * Validates a node's config and returns what should be written, or the first
 * thing wrong with it. Every failure names the field so the author can fix it
 * without reading the engine.
 */
export function planDatabaseUpdate(input: {
  table?: unknown;
  match?: unknown;
  values?: unknown;
}): DatabaseUpdatePlan {
  const table = writableTable(input.table);
  if (!table) {
    const given = String(input.table ?? "").trim();
    return {
      ok: false,
      error: given
        ? `"${given}" is not a table this node can write to. Allowed: ${writableTableNames().join(", ")}.`
        : `Choose a table. Allowed: ${writableTableNames().join(", ")}.`,
    };
  }

  const match = asObject(input.match);
  if (!match) {
    return { ok: false, error: `"Match rows where" must be a JSON object, for example {"id": "…"}.` };
  }
  if (Object.keys(match).length === 0) {
    return {
      ok: false,
      error: `"Match rows where" is empty. Without a condition this node would rewrite every row in ${table.name}.`,
    };
  }

  const values = asObject(input.values);
  if (!values) {
    return { ok: false, error: `"Set these fields" must be a JSON object, for example {"status": "qualified"}.` };
  }
  const cleanValues: Record<string, unknown> = {};
  for (const [column, value] of Object.entries(values)) {
    if ((PROTECTED_COLUMNS as readonly string[]).includes(column)) continue;
    cleanValues[column] = value;
  }
  if (Object.keys(cleanValues).length === 0) {
    return {
      ok: false,
      error: `"Set these fields" has nothing to write — ${PROTECTED_COLUMNS.join(", ")} cannot be set by this node.`,
    };
  }

  const cleanMatch: Record<string, unknown> = {};
  for (const [column, value] of Object.entries(match)) {
    if ((PROTECTED_COLUMNS as readonly string[]).includes(column) && column !== "id") continue;
    cleanMatch[column] = value;
  }

  return { ok: true, table, match: cleanMatch, values: cleanValues };
}
