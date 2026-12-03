/**
 * In-memory stand-in for the slice of the Supabase client the workflow engine
 * touches.
 *
 * Deliberately dumb: it implements only the filter semantics the engine relies
 * on (`eq` / `in` / `lte` / `order` / `limit` / `single` / `maybeSingle`) so a
 * failing assertion points at engine behaviour rather than at a clever fake.
 *
 * Real SQL semantics (unique indexes, partial indexes, postponed constraints,
 * RLS) are covered separately by `tests/integration/workflow-waits.postgres.test.ts`,
 * which runs the same code paths against an actual Postgres.
 */
export type Row = Record<string, unknown>;

type Filter =
  | { kind: "eq"; column: string; value: unknown }
  | { kind: "in"; column: string; values: unknown[] }
  | { kind: "neq"; column: string; value: unknown }
  | { kind: "lte"; column: string; value: unknown }
  | { kind: "gte"; column: string; value: unknown };

const looseEqual = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (a === null || a === undefined) return b === null || b === undefined;
  return String(a) === String(b);
};

export class FakeQuery {
  private filters: Filter[] = [];
  private limitN: number | null = null;
  private op: "select" | "insert" | "update" | "delete" = "select";
  private payload: Row | Row[] | null = null;
  private wantSingle = false;
  private wantMaybeSingle = false;
  private returning: string | null = null;

  constructor(
    private readonly db: FakeDb,
    private readonly table: string,
  ) {}

  insert(payload: Row | Row[]) {
    this.op = "insert";
    this.payload = payload;
    return this;
  }
  update(payload: Row) {
    this.op = "update";
    this.payload = payload;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  select(columns?: string) {
    this.returning = columns ?? "*";
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push({ kind: "eq", column, value });
    return this;
  }
  in(column: string, values: unknown[]) {
    this.filters.push({ kind: "in", column, values });
    return this;
  }
  neq(column: string, value: unknown) {
    this.filters.push({ kind: "neq", column, value });
    return this;
  }
  or() {
    return this;
  }
  not() {
    return this;
  }
  is(column: string, value: unknown) {
    this.filters.push({ kind: "eq", column, value });
    return this;
  }
  lte(column: string, value: unknown) {
    this.filters.push({ kind: "lte", column, value });
    return this;
  }
  gte(column: string, value: unknown) {
    this.filters.push({ kind: "gte", column, value });
    return this;
  }
  // The fake keeps insertion order, which is what the engine's queries assume
  // anyway (`wait_expires_at` ascending ⇒ insertion order for seeded fixtures).
  order() {
    return this;
  }
  limit(n: number) {
    this.limitN = n;
    return this;
  }
  single() {
    this.wantSingle = true;
    return this.execute();
  }
  maybeSingle() {
    this.wantMaybeSingle = true;
    return this.execute();
  }
  then(resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }

  private matches(row: Row): boolean {
    for (const f of this.filters) {
      if (f.kind === "eq" && !looseEqual(row[f.column], f.value)) return false;
      if (f.kind === "neq" && looseEqual(row[f.column], f.value)) return false;
      if (f.kind === "in" && !f.values.some((v) => looseEqual(row[f.column], v))) return false;
      if (f.kind === "lte") {
        const left = row[f.column];
        if (left === null || left === undefined) return false;
        if (String(left) > String(f.value)) return false;
      }
      if (f.kind === "gte") {
        const left = row[f.column];
        if (left === null || left === undefined) return false;
        if (String(left) < String(f.value)) return false;
      }
    }
    return true;
  }

  private execute(): { data: unknown; error: null } {
    const rows = this.db.rows(this.table);

    if (this.op === "insert") {
      const incoming = Array.isArray(this.payload) ? this.payload : [this.payload ?? {}];
      const inserted = incoming.map((r) => {
        const row: Row = { id: r.id ?? `${this.table}-${rows.length + 1}`, ...r };
        rows.push(row);
        return row;
      });
      const single = this.wantSingle || this.wantMaybeSingle;
      const data = this.returning ? (single && inserted.length === 1 ? inserted[0] : inserted) : null;
      return { data, error: null };
    }

    if (this.op === "update") {
      const targets = rows.filter((r) => this.matches(r));
      for (const row of targets) Object.assign(row, this.payload as Row);
      return { data: this.returning ? targets : null, error: null };
    }

    if (this.op === "delete") {
      const keep = rows.filter((r) => !this.matches(r));
      const removed = rows.length - keep.length;
      this.db.tables[this.table] = keep;
      return { data: this.returning ? keep : null, error: null, count: removed } as never;
    }

    let selected = rows.filter((r) => this.matches(r));
    if (this.limitN !== null) selected = selected.slice(0, this.limitN);
    if (this.wantSingle || this.wantMaybeSingle) return { data: selected[0] ?? null, error: null };
    return { data: selected, error: null };
  }
}

export class FakeDb {
  readonly tables: Record<string, Row[]> = {};

  rows(table: string): Row[] {
    this.tables[table] ??= [];
    return this.tables[table];
  }

  from(table: string) {
    return new FakeQuery(this, table);
  }

  reset(): void {
    for (const key of Object.keys(this.tables)) delete this.tables[key];
  }
}
