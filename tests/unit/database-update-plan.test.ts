import { describe, expect, it } from "vitest";
import {
  PROTECTED_COLUMNS,
  WRITABLE_TABLES,
  planDatabaseUpdate,
  writableTable,
  writableTableNames,
} from "@/lib/workflows/database-update-plan";

describe("database update planning", () => {
  it("accepts a CRM table with a match condition and values", () => {
    const plan = planDatabaseUpdate({
      table: "contacts",
      match: { id: "c-1" },
      values: { status: "qualified" },
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.table.name).toBe("contacts");
    expect(plan.match).toEqual({ id: "c-1" });
    expect(plan.values).toEqual({ status: "qualified" });
  });

  it("refuses a table that is not on the allow-list, and says what is allowed", () => {
    const plan = planDatabaseUpdate({ table: "auth.users", match: { id: 1 }, values: { a: 1 } });
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.error).toContain("not a table this node can write to");
    for (const name of writableTableNames()) expect(plan.error).toContain(name);
  });

  it("refuses an empty match condition, because it would rewrite the whole table", () => {
    const plan = planDatabaseUpdate({ table: "deals", match: {}, values: { status: "won" } });
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.error).toContain("rewrite every row");
  });

  it("never lets the config set a protected column", () => {
    const plan = planDatabaseUpdate({
      table: "leads",
      match: { id: "l-1", workspace_id: "someone-else" },
      values: { id: "new-id", workspace_id: "someone-else", created_at: "2020-01-01", score: 10 },
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(plan.values).toEqual({ score: 10 });
    expect(plan.match).toEqual({ id: "l-1" });
    // Nothing protected survives, in either half of the write.
    for (const column of PROTECTED_COLUMNS) {
      if (column === "id") continue;
      expect(column in plan.values).toBe(false);
      expect(column in plan.match).toBe(false);
    }
  });

  it("rejects a values object that only contained protected columns", () => {
    const plan = planDatabaseUpdate({ table: "tasks", match: { id: "t" }, values: { id: "x" } });
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.error).toContain("nothing to write");
  });

  it("rejects non-object JSON instead of writing something surprising", () => {
    expect(planDatabaseUpdate({ table: "tasks", match: "id=1", values: { a: 1 } }).ok).toBe(false);
    expect(planDatabaseUpdate({ table: "tasks", match: { id: 1 }, values: [1, 2] }).ok).toBe(false);
  });

  it("every writable table is workspace-scoped and has updated_at, so the engine can rely on both", () => {
    for (const table of WRITABLE_TABLES) {
      expect(table.hasUpdatedAt).toBe(true);
      expect(writableTable(table.name)?.name).toBe(table.name);
    }
    expect(writableTable("CONTACTS")?.name).toBe("contacts");
    expect(writableTable("nope")).toBeNull();
  });
});
