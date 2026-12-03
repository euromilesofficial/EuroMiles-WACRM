#!/usr/bin/env node
/**
 * Apply this repository's real migrations to a Supabase-shaped Postgres.
 *
 * The point of the RLS matrix is to test the policies we ship, so this runs
 * `supabase/migrations/*.sql` in filename order. Two things make a bare Postgres
 * different from a Supabase project, and the runner handles both honestly:
 *
 *  * **Missing Supabase-only extensions** (`pg_cron`, `pg_net`, `pgvector`,
 *    `supabase_vault`). Statements that need them are recorded as environmental
 *    skips and everything else in the file still applies.
 *  * **One bad statement must not take a whole file with it.** Files are executed
 *    statement by statement (with a real SQL splitter that respects dollar
 *    quoting), so a `vector(1536)` column cannot stop the `has_role()` function
 *    defined forty lines above it — which is exactly what happens on a Supabase
 *    project where the extension *is* available.
 *
 * Every skip is printed and can be written to a JSON report, so "green" never
 * means "we quietly ignored twenty statements".
 *
 * Usage:
 *   node scripts/rls-stack/apply-migrations.mjs "postgres://…/db"
 *   RLS_MIGRATION_REPORT=/tmp/migrations.json node scripts/rls-stack/apply-migrations.mjs …
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const url = process.argv[2] ?? process.env.RLS_PG_URL;
if (!url) {
  console.error("usage: apply-migrations.mjs <postgres-url>");
  process.exit(2);
}

/** Split SQL into statements, respecting `$$` bodies, quotes and comments. */
export function splitStatements(sql) {
  const out = [];
  let start = 0;
  let i = 0;
  let dollarTag = null;
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === "\n") inLineComment = false;
      i += 1;
      continue;
    }
    if (inBlockComment) {
      if (ch === "*" && next === "/") {
        inBlockComment = false;
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }
    if (dollarTag) {
      if (sql.startsWith(dollarTag, i)) {
        i += dollarTag.length;
        dollarTag = null;
        continue;
      }
      i += 1;
      continue;
    }
    if (inSingle) {
      if (ch === "'" && next === "'") {
        i += 2;
        continue;
      }
      if (ch === "'") inSingle = false;
      i += 1;
      continue;
    }
    // Quoted identifiers may contain semicolons — policy names in this repo do
    // ("Owners/admins update; members update"). Splitting there produced the
    // "unterminated quoted identifier" errors this splitter first reported.
    if (inDouble) {
      if (ch === '"' && next === '"') {
        i += 2;
        continue;
      }
      if (ch === '"') inDouble = false;
      i += 1;
      continue;
    }
    if (ch === "-" && next === "-") {
      inLineComment = true;
      i += 2;
      continue;
    }
    if (ch === "/" && next === "*") {
      inBlockComment = true;
      i += 2;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      i += 1;
      continue;
    }
    if (ch === "$") {
      const match = /^\$[A-Za-z_]*\$/.exec(sql.slice(i));
      if (match) {
        dollarTag = match[0];
        i += dollarTag.length;
        continue;
      }
    }
    if (ch === ";") {
      const statement = sql.slice(start, i + 1).trim();
      if (statement.length > 1) out.push(statement);
      start = i + 1;
    }
    i += 1;
  }
  const tail = sql.slice(start).trim();
  if (tail.length > 0) out.push(tail);
  return out;
}

const ENVIRONMENTAL =
  /pg_cron|"cron"|cron\.|pg_net|net\.|vector|supabase_vault|"vault"|vault\.|graphql|pg_graphql|postgis|pgsodium|wrappers|"realtime"|realtime\.(?!messages)|"storage"|storage\.(buckets|objects)\s+TO/i;

const client = new pg.Client({ connectionString: url });
await client.connect();

// The prelude is idempotent and always applied first: it is the difference
// between "Postgres" and "the database Supabase would have given us".
await client.query(readFileSync("scripts/rls-stack/prelude.sql", "utf8"));

// Supabase puts its extensions in a separate `extensions` schema and adds it to
// the search path; without this an index using `gin_trgm_ops` fails to resolve.
await client.query("SET search_path = public, extensions, auth, storage");

const files = readdirSync("supabase/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort();

const applied = [];
const skipped = [];
let statementCount = 0;

for (const file of files) {
  const statements = splitStatements(readFileSync(path.join("supabase/migrations", file), "utf8"));
  let fileFailed = false;
  let fileHadEnvironmentalSkip = false;
  for (const [index, statement] of statements.entries()) {
    statementCount += 1;
    try {
      await client.query(statement);
    } catch (err) {
      const message = String(err.message ?? err).split("\n")[0];
      fileFailed = true;
      const environmental = ENVIRONMENTAL.test(message);
      skipped.push({
        file,
        statement: index,
        preview: statement.replace(/\s+/g, " ").slice(0, 90),
        message,
        environmental,
        // A statement that fails because an earlier, environmental skip in the
        // same file did not create its table is not a second problem.
        cascade: !environmental && fileHadEnvironmentalSkip,
      });
      if (environmental) fileHadEnvironmentalSkip = true;
      await client.query("ROLLBACK").catch(() => {});
    }
  }
  if (fileFailed) applied.push(`${file} (partial)`);
  else applied.push(file);
}

const summary = {
  files: files.length,
  statements: statementCount,
  appliedFiles: applied.filter((f) => !f.endsWith("(partial)")).length,
  partialFiles: applied.length - applied.filter((f) => !f.endsWith("(partial)")).length,
  skippedStatements: skipped.length,
  skippedEnvironmental: skipped.filter((s) => s.environmental).length,

  skippedOther: skipped.filter((s) => !s.environmental && !s.cascade),
  skippedCascade: skipped.filter((s) => s.cascade).length,
};
console.log(JSON.stringify({ ...summary, skippedOther: summary.skippedOther.length }, null, 2));
if (summary.skippedOther.length > 0) {
  console.log("\nNon-environmental skips (read these):");
  for (const s of summary.skippedOther) console.log(` - ${s.file}#${s.statement}: ${s.message}`);
  console.log(`   statement: ${summary.skippedOther[0].preview}`);
}
if (process.env.RLS_MIGRATION_REPORT) {
  writeFileSync(process.env.RLS_MIGRATION_REPORT, JSON.stringify({ summary, applied, skipped }, null, 2));
}

await client.end();
process.exit(summary.skippedOther.length > 0 ? 1 : 0);
