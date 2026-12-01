/**
 * A Supabase-shaped client backed by a real Postgres connection.
 *
 * Why this exists: the workflow engine talks to Supabase through a fluent
 * query builder, so every test up to now ran against an in-memory fake. That
 * proves the engine's own logic but proves nothing about the SQL it emits —
 * column names, `NOT NULL`s, partial/unique indexes, `timestamptz` handling or
 * the `wf_queue_lease` function. This adapter translates the subset of the
 * builder the workflow code uses into real SQL, so the integration test
 * exercises the actual database contract.
 *
 * Deliberately NOT a full PostgREST implementation:
 *   - `.or()`, `.not()`, embedded resources and `count` are unsupported and
 *     throw, so a code path that starts relying on them fails loudly here
 *     rather than silently returning wrong rows.
 *   - Column projection is ignored (`SELECT *`); PostgREST narrows columns and
 *     this does not, which cannot change behaviour for the code under test.
 *   - It connects with a superuser role, so **RLS is not exercised** — RLS is
 *     verified by the migrations and by app-level tests, not here.
 */
import type { Pool } from "pg";

export type PgError = { message: string; code?: string; details?: string };
export type PgResponse<T = unknown> = { data: T | null; error: PgError | null; count?: number | null };

type Filter = { sql: string; value?: unknown; multi?: unknown[] };
type Mode = "select" | "insert" | "update" | "delete";

const UNSUPPORTED = (feature: string) =>
  new Error(`pg-supabase: ${feature} is not supported by the test adapter`);

export class PgSnap {
  constructor(private readonly pool: Pool) {}

  from(table: string): PgQuery {
    return new PgQuery(this.pool, table);
  }

  /** Calls a Postgres function: `SELECT * FROM fn(args…)`. */
  async rpc(fn: string, args: Record<string, unknown> = {}): Promise<PgResponse<Record<string, unknown>[]>> {
    const names = Object.keys(args);
    const placeholders = names.map((_, i) => `$${i + 1}`);
    const sql = `SELECT * FROM public.${fn}(${names
      .map((n, i) => `${n} => ${placeholders[i]}`)
      .join(", ")})`;
    return runQuery(this.pool, sql, names.map((n) => args[n]), "many");
  }
}

async function runQuery<T>(
  pool: Pool,
  sql: string,
  values: unknown[],
  shape: "single" | "maybe" | "many",
): Promise<PgResponse<T>> {
  try {
    const result = await pool.query(sql, values as never[]);
    if (shape === "single") {
      if (result.rows.length === 1) return { data: result.rows[0] as T, error: null };
      return {
        data: null,
        error: {
          message:
            result.rows.length === 0
              ? "PGRST116: JSON object requested, 0 rows returned"
              : "PGRST116: JSON object requested, multiple rows returned",
          code: "PGRST116",
        },
      };
    }
    if (shape === "maybe") {
      if (result.rows.length > 1) {
        return {
          data: null,
          error: { message: "PGRST116: multiple rows returned for maybeSingle", code: "PGRST116" },
        };
      }
      return { data: (result.rows[0] ?? null) as T, error: null };
    }
    return { data: result.rows as T, error: null, count: result.rowCount };
  } catch (err) {
    const e = err as { message?: string; code?: string; details?: string };
    return { data: null, error: { message: e.message ?? String(err), code: e.code, details: e.details } };
  }
}

class PgQuery implements PromiseLike<PgResponse<unknown>> {
  private mode: Mode = "select";
  private filters: Filter[] = [];
  private payload: Record<string, unknown> | Record<string, unknown>[] | null = null;
  private limitN: number | null = null;
  private shape: "many" | "single" | "maybe" = "many";
  private orderBy: Array<{ column: string; ascending: boolean }> = [];
  private returning = false;

  constructor(
    private readonly pool: Pool,
    private readonly table: string,
  ) {}

  select(_columns?: string) {
    this.returning = true;
    return this;
  }
  insert(payload: Record<string, unknown> | Record<string, unknown>[]) {
    this.mode = "insert";
    this.payload = payload;
    return this;
  }
  update(payload: Record<string, unknown>) {
    this.mode = "update";
    this.payload = payload;
    return this;
  }
  delete() {
    this.mode = "delete";
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push(value === null ? { sql: `${quote(column)} IS NULL` } : { sql: `${quote(column)} = $N`, value });
    return this;
  }
  /** PostgREST `.ilike` — case-insensitive match on the literal pattern. */
  ilike(column: string, pattern: string) {
    this.filters.push({ sql: `${quote(column)} ILIKE $N`, value: pattern });
    return this;
  }
  /** PostgREST `.like` — case-sensitive match on the literal pattern. */
  like(column: string, pattern: string) {
    this.filters.push({ sql: `${quote(column)} LIKE $N`, value: pattern });
    return this;
  }
  neq(column: string, value: unknown) {
    this.filters.push({ sql: `${quote(column)} <> $N`, value });
    return this;
  }
  in(column: string, values: unknown[]) {
    if (values.length === 0) {
      this.filters.push({ sql: "FALSE" });
      return this;
    }
    this.filters.push({ sql: `${quote(column)} = ANY($N)`, value: values });
    return this;
  }
  is(column: string, value: unknown) {
    if (value === null) {
      this.filters.push({ sql: `${quote(column)} IS NULL` });
      return this;
    }
    this.filters.push({ sql: `${quote(column)} IS NOT DISTINCT FROM $N`, value });
    return this;
  }
  lte(column: string, value: unknown) {
    this.filters.push({ sql: `${quote(column)} <= $N`, value });
    return this;
  }
  gte(column: string, value: unknown) {
    this.filters.push({ sql: `${quote(column)} >= $N`, value });
    return this;
  }
  limit(n: number) {
    this.limitN = n;
    return this;
  }
  order(column: string, options?: { ascending?: boolean }) {
    this.orderBy.push({ column, ascending: options?.ascending !== false });
    return this;
  }
  /**
   * PostgREST `or` syntax, restricted to the forms this codebase uses:
   * `column.eq.value` and `column.is.null`, comma-separated. Anything else
   * throws rather than being silently ignored, so a new query shape surfaces
   * here instead of producing wrong rows.
   */
  or(expression: string) {
    type Part = string | { sql: string; value: unknown };
    const parts: Part[] = expression.split(",").map((raw): Part => {
      const [column, operator, ...rest] = raw.trim().split(".");
      const value = rest.join(".");
      if (!column || !operator) throw UNSUPPORTED(`.or("${expression}")`);
      if (operator === "is" && value === "null") return `${quote(column)} IS NULL`;
      if (operator === "is" && value === "not.null") return `${quote(column)} IS NOT NULL`;
      if (operator === "eq") return { sql: `${quote(column)} = $or`, value };
      throw UNSUPPORTED(`.or("${expression}")`);
    });

    const bound = parts.filter((part): part is { sql: string; value: unknown } => typeof part !== "string");
    const values = bound.map((part) => part.value);
    let index = 0;
    const sql = parts
      .map((part) => (typeof part === "string" ? part : part.sql.replace("$or", `$multi:${index++}`)))
      .join(" OR ");

    this.filters.push(values.length ? { sql: `(${sql})`, multi: values } : { sql: `(${sql})` });
    return this;
  }
  /**
   * Only the shape the analytics engine uses: `.not(column, "is", null)` for
   * "this column must be set" (e.g. a click attributed to a campaign).
   */
  not(column: string, operator: string, value: unknown) {
    if (operator !== "is" || value !== null) {
      throw UNSUPPORTED(`.not(${column}, ${operator}, …)`);
    }
    this.filters.push({ sql: `${quote(column)} IS NOT NULL` });
    return this;
  }
  single() {
    this.shape = "single";
    return this.execute();
  }
  maybeSingle() {
    this.shape = "maybe";
    return this.execute();
  }
  then<R1 = PgResponse<unknown>, R2 = never>(
    onfulfilled?: ((value: PgResponse<unknown>) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): PromiseLike<R1 | R2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }

  private build(): { sql: string; values: unknown[] } {
    const values: unknown[] = [];
    const bind = (value: unknown): string => {
      values.push(value);
      return `$${values.length}`;
    };
    const where = this.filters.length
      ? ` WHERE ${this.filters
          .map((f) => {
            if (f.multi) {
              return f.sql.replace(/\$multi:(\d+)/g, (_m, idx: string) => bind(f.multi![Number(idx)]));
            }
            return f.sql.replace("$N", () => bind(f.value));
          })
          .join(" AND ")}`
      : "";
    const table = `public.${quote(this.table)}`;

    if (this.mode === "insert") {
      const rows = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
      const columns = Object.keys(rows[0] ?? {});
      const tuples = rows.map(
        (row) => `(${columns.map((c) => bind(normalise(row[c]))).join(", ")})`,
      );
      return {
        sql: `INSERT INTO ${table} (${columns.map(quote).join(", ")}) VALUES ${tuples.join(", ")} RETURNING *`,
        values,
      };
    }

    if (this.mode === "update") {
      const entries = Object.entries(this.payload ?? {});
      const sets = entries.map(([column, value]) => `${quote(column)} = ${bind(normalise(value))}`);
      return {
        sql: `UPDATE ${table} SET ${sets.join(", ")}${where}${this.returning ? " RETURNING *" : ""}`,
        values,
      };
    }

    if (this.mode === "delete") {
      return { sql: `DELETE FROM ${table}${where}`, values };
    }

    const order = this.orderBy.length
      ? ` ORDER BY ${this.orderBy.map((o) => `${quote(o.column)} ${o.ascending ? "ASC" : "DESC"}`).join(", ")}`
      : "";
    const limit = this.limitN !== null ? ` LIMIT ${Math.trunc(this.limitN)}` : "";
    return { sql: `SELECT * FROM ${table}${where}${order}${limit}`, values };
  }

  private async execute(): Promise<PgResponse<unknown>> {
    const { sql, values } = this.build();
    return runQuery(this.pool, sql, values, this.shape);
  }
}

/** Objects and arrays become JSON literals; `undefined` becomes SQL NULL. */
function normalise(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null) return null;
  if (Array.isArray(value)) return value;
  if (typeof value === "object" && !(value instanceof Date)) return JSON.stringify(value);
  return value;
}

function quote(identifier: string): string {
  // PostgREST allows a JSON path in a column position — `.eq("metadata->>page_id", x)`
  // means `metadata ->> 'page_id'`. The Messenger thread resolver uses exactly
  // that to find conversations created before `external_conversation_id`
  // existed, so the harness has to support it or that code path is untestable.
  const arrow = identifier.match(/^([a-z_][a-z0-9_]*)\s*(->>|->)\s*([a-z_][a-z0-9_]*)$/i);
  if (arrow) {
    const [, column, operator, key] = arrow;
    return `("${column}" ${operator} '${key}')`;
  }
  if (!/^[a-z_][a-z0-9_]*$/i.test(identifier)) {
    throw new Error(`pg-supabase: refusing to quote suspicious identifier "${identifier}"`);
  }
  return `"${identifier}"`;
}
