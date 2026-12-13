#!/usr/bin/env node
/**
 * Install/integration script for the CMS module (Mailpurse page+email
 * builder + ElmapiCMS headless content), copying it from this drop
 * folder into a real CRM checkout.
 *
 * This script NEVER touches a live database and NEVER runs npm install
 * by itself — both of those are explicitly left to a human (or Arena) to
 * run, on purpose. It only copies files and prints exact commands. This
 * matches the standing rule for this module: migrations are prepared,
 * never applied, from an automated tool.
 *
 * Usage:
 *   node scripts/install-cms-module.mjs --target /path/to/crm/repo --plan
 *   node scripts/install-cms-module.mjs --target /path/to/crm/repo --copy-files
 *   node scripts/install-cms-module.mjs --target /path/to/crm/repo --prepare-migrations
 *
 * Flags:
 *   --target <path>        Required for anything but --plan with no target. Root of the real CRM repo.
 *   --plan                 Print what would happen. Default when no action flag is given.
 *   --copy-files           Copy src/features/cms, the cms.*.tsx routes, and the public media route into --target.
 *   --prepare-migrations   Copy the 9 *_RENAME_TIMESTAMP.sql migrations into --target/supabase/migrations
 *                          with real, sequential timestamp filenames that sort after --target's existing migrations.
 *   --force                Overwrite files that already exist at the destination (default: skip existing files, report them).
 *   --all                  Shorthand for --copy-files --prepare-migrations.
 */
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = path.resolve(HERE, "..");

const args = process.argv.slice(2);
function flag(name) {
  return args.includes(`--${name}`);
}
function value(name) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

const target = value("target");
const force = flag("force");
const doCopy = flag("copy-files") || flag("all");
const doMigrations = flag("prepare-migrations") || flag("all");
const planOnly = flag("plan") || (!doCopy && !doMigrations);

/** Deps this module's ported editor code actually imports, with the exact versions verified against Mailpurse's own package.json this session. Not guessed. */
const REQUIRED_DEPS = {
  "framer-motion": "^12.42.2",
  gradflow: "^0.2.0",
  juice: "^12.2.8",
  "react-color": "^2.19.3",
  "react-range": "^1.10.0",
};

/** Files/dirs copied verbatim into the target repo's own src tree. */
const COPY_MAP = [
  { from: "src/features/cms", to: "src/features/cms", dir: true },
  { from: "src/routes/api/public/cms-media/$.ts", to: "src/routes/api/public/cms-media/$.ts", dir: false },
];

function log(line) {
  process.stdout.write(`${line}\n`);
}

function findCmsRoutes() {
  const routesDir = path.join(SRC_ROOT, "src/routes/_authenticated");
  if (!fs.existsSync(routesDir)) return [];
  return fs
    .readdirSync(routesDir)
    .filter((f) => f.startsWith("cms."))
    .map((f) => ({ from: `src/routes/_authenticated/${f}`, to: `src/routes/_authenticated/${f}`, dir: false }));
}

function copyRecursive(from, to) {
  const stat = fs.statSync(from);
  if (stat.isDirectory()) {
    fs.mkdirSync(to, { recursive: true });
    for (const entry of fs.readdirSync(from)) {
      copyRecursive(path.join(from, entry), path.join(to, entry));
    }
    return;
  }
  if (fs.existsSync(to) && !force) {
    log(`  skip (exists, use --force to overwrite): ${to}`);
    return;
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  log(`  wrote: ${to}`);
}

function checkDeps(targetRoot) {
  const pkgPath = path.join(targetRoot, "package.json");
  if (!fs.existsSync(pkgPath)) {
    log(`  WARNING: no package.json found at ${pkgPath} — cannot check dependencies.`);
    return;
  }
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  const have = { ...pkg.dependencies, ...pkg.devDependencies };
  const missing = Object.entries(REQUIRED_DEPS).filter(([name]) => !have[name]);
  if (missing.length === 0) {
    log("  all required dependencies already present.");
    return;
  }
  log("  missing dependencies — run this yourself (this script will not run npm install):");
  log(`    npm install ${missing.map(([name, ver]) => `${name}@${ver.replace(/^\^/, "")}`).join(" ")}`);
}

function nextMigrationTimestamps(targetRoot, count) {
  const migrationsDir = path.join(targetRoot, "supabase/migrations");
  let base = new Date();
  if (fs.existsSync(migrationsDir)) {
    const existing = fs
      .readdirSync(migrationsDir)
      .map((f) => f.match(/^(\d{14})_/)?.[1])
      .filter(Boolean)
      .sort();
    const last = existing[existing.length - 1];
    if (last) {
      // Start one second after the latest existing migration, not "now",
      // so these always sort after whatever's already in the target repo.
      const y = last.slice(0, 4), mo = last.slice(4, 6), d = last.slice(6, 8);
      const h = last.slice(8, 10), mi = last.slice(10, 12), s = last.slice(12, 14);
      base = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s) + 1000);
    }
  }
  const stamps = [];
  for (let i = 0; i < count; i++) {
    const t = new Date(base.getTime() + i * 1000);
    const pad = (n, len = 2) => String(n).padStart(len, "0");
    stamps.push(
      `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}${pad(t.getUTCSeconds())}`
    );
  }
  return stamps;
}

function prepareMigrations(targetRoot) {
  const srcMigrationsDir = path.join(SRC_ROOT, "supabase/migrations");
  const destMigrationsDir = path.join(targetRoot, "supabase/migrations");
  const files = fs
    .readdirSync(srcMigrationsDir)
    .filter((f) => f.endsWith("__RENAME_TIMESTAMP.sql"))
    .sort(); // "00000000000001_..." sorts correctly as plain strings
  const stamps = nextMigrationTimestamps(targetRoot, files.length);
  fs.mkdirSync(destMigrationsDir, { recursive: true });
  files.forEach((file, i) => {
    const suffix = file.replace(/^\d+_/, "").replace(/__RENAME_TIMESTAMP\.sql$/, "");
    const destName = `${stamps[i]}_${suffix}.sql`;
    const destPath = path.join(destMigrationsDir, destName);
    if (fs.existsSync(destPath) && !force) {
      log(`  skip (exists, use --force to overwrite): ${destPath}`);
      return;
    }
    fs.copyFileSync(path.join(srcMigrationsDir, file), destPath);
    log(`  wrote: ${destName}`);
  });
}

log("CMS module installer");
log(`source: ${SRC_ROOT}`);

if (planOnly) {
  log("\nPLAN (no files written — pass --copy-files / --prepare-migrations / --all to act):");
  log("  1. Copy src/features/cms and the cms.*.tsx routes + public media route into --target.");
  log("  2. Rename the 9 *_RENAME_TIMESTAMP.sql migrations to real, sequential timestamps and copy into --target/supabase/migrations.");
  log("  3. Report any of this module's npm dependencies missing from --target/package.json (you install them).");
  log("  4. Print — never run — the command to apply the migrations against a real database.");
  log("\nManual checklist, in order, before you apply the migrations for real:");
  log("  - Confirm --target's database already has public.is_workspace_member(workspace_id uuid, user_id uuid) — every CMS RLS policy depends on it.");
  log("  - Review supabase/migrations/00000000000002_cms_enterprise_additions and 00000000000008_cms_design_tokens for any naming collisions with --target's existing schema.");
  log("  - Apply migrations (e.g. `npx supabase db push`, run from --target) against a staging database first.");
  log("  - Regenerate --target's generated Supabase types afterward (e.g. `npx supabase gen types typescript`).");
  log("  - Re-run this module's seed check: confirm cms_templates has 15 built-in rows (7 page + 3 lead-form page + 5 email) after the 00000000000006 seed migration applies.");
  process.exit(0);
}

if (!target) {
  log("\nERROR: --target <path-to-crm-repo> is required for --copy-files / --prepare-migrations / --all.");
  process.exit(1);
}
const targetRoot = path.resolve(target);
if (!fs.existsSync(targetRoot)) {
  log(`\nERROR: target path does not exist: ${targetRoot}`);
  process.exit(1);
}

if (doCopy) {
  log("\nCopying files:");
  for (const entry of [...COPY_MAP, ...findCmsRoutes()]) {
    copyRecursive(path.join(SRC_ROOT, entry.from), path.join(targetRoot, entry.to));
  }
  log("\nChecking dependencies:");
  checkDeps(targetRoot);
}

if (doMigrations) {
  log("\nPreparing migrations (file copy only — nothing applied to any database):");
  prepareMigrations(targetRoot);
  log("\nTo apply these for real (run yourself, against a staging database first):");
  log(`  cd ${targetRoot} && npx supabase db push`);
}

log("\nDone. Nothing was applied to a live database and no npm install was run.");
