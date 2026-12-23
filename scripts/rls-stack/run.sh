#!/usr/bin/env bash
#
# Boot a PostgREST-backed RLS stack and run `npm run test:rls` against it.
#
#   scripts/rls-stack/run.sh
#
# Needs: a Postgres the caller can create databases on, node, curl, and network
# access once to fetch the PostgREST binary (cached in .rls-stack/).
#
# Environment:
#   RLS_PG_URL          Postgres URL with CREATEDB rights
#                       (default postgres://postgres:postgres@127.0.0.1:5432/postgres)
#   RLS_DB              database name (default supabase_rls_test)
#   RLS_POSTGREST_PORT  port for the API (default 3111)
#   RLS_SKIP_DOWNLOAD   set to 1 to require an existing .rls-stack/postgrest
#
# What it does NOT do: run GoTrue, storage or realtime. Those are separate
# services; see docs/ci-rls-matrix.md for exactly what that leaves untested.
set -euo pipefail

cd "$(dirname "$0")/../.."

PG_URL="${RLS_PG_URL:-postgres://postgres:postgres@127.0.0.1:5432/postgres}"
DB="${RLS_DB:-supabase_rls_test}"
PORT="${RLS_POSTGREST_PORT:-3111}"
BIN_DIR=".rls-stack"
BIN="$BIN_DIR/postgrest"
PGREST_VERSION="${PGREST_VERSION:-v16.6}"

mkdir -p "$BIN_DIR"

if [[ ! -x "$BIN" ]]; then
  if [[ "${RLS_SKIP_DOWNLOAD:-0}" == "1" ]]; then
    echo "error: $BIN is missing and RLS_SKIP_DOWNLOAD=1" >&2
    exit 1
  fi
  echo "[rls] fetching PostgREST $PGREST_VERSION"
  curl -sL -o "$BIN_DIR/postgrest.tar.xz" \
    "https://github.com/PostgREST/postgrest/releases/download/${PGREST_VERSION}/postgrest-${PGREST_VERSION}-linux-static-x86-64.tar.xz"
  tar -xf "$BIN_DIR/postgrest.tar.xz" -C "$BIN_DIR"
  rm -f "$BIN_DIR/postgrest.tar.xz"
fi
echo "[rls] postgrest $("$BIN" --version)"

echo "[rls] recreating database $DB"
node -e '
const { Client } = require("pg");
const url = process.argv[1];
const db = process.argv[2];
(async () => {
  const admin = new URL(url);
  const target = new URL(url);
  admin.pathname = "/postgres";
  const c = new Client({ connectionString: admin.toString() });
  await c.connect();
  await c.query(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`);
  await c.query(`CREATE DATABASE ${db}`);
  await c.end();
  target.pathname = `/${db}`;
  console.log(target.toString());
})().catch((e) => { console.error(e.message); process.exit(1); });
' "$PG_URL" "$DB" > "$BIN_DIR/db-url"
DB_URL="$(cat "$BIN_DIR/db-url")"

echo "[rls] applying migrations from supabase/migrations"
RLS_MIGRATION_REPORT="$BIN_DIR/migrations.json" \
  node scripts/rls-stack/apply-migrations.mjs "$DB_URL" | tail -12

# PostgREST connects as `authenticator` and SET ROLEs from there; the role and
# its password come from scripts/rls-stack/prelude.sql.
AUTH_DB_URL="$(node -e '
const u = new URL(process.argv[1]);
u.username = "authenticator";
u.password = "postgres";
console.log(u.toString());
' "$DB_URL")"

SECRET="${RLS_JWT_SECRET:-$(openssl rand -hex 32)}"
echo "$SECRET" > "$BIN_DIR/jwt-secret"
chmod 600 "$BIN_DIR/jwt-secret"

echo "[rls] starting PostgREST on 127.0.0.1:$PORT"
PGRST_DB_URI="$AUTH_DB_URL" \
PGRST_DB_SCHEMAS=public \
PGRST_DB_ANON_ROLE=anon \
PGRST_JWT_SECRET="$SECRET" \
PGRST_SERVER_PORT="$PORT" \
PGRST_SERVER_HOST=127.0.0.1 \
PGRST_DB_EXTRA_SEARCH_PATH="public,extensions" \
PGRST_LOG_LEVEL=warn \
  "$BIN" &
PGREST_PID=$!
trap 'kill "$PGREST_PID" 2>/dev/null || true' EXIT

for i in $(seq 1 60); do
  if curl -sf "http://127.0.0.1:$PORT/" > /dev/null; then break; fi
  sleep 0.5
  if [[ "$i" == "60" ]]; then
    echo "error: PostgREST did not become ready" >&2
    exit 1
  fi
done
echo "[rls] PostgREST ready"

RLS_POSTGREST_URL="http://127.0.0.1:$PORT" \
RLS_JWT_SECRET="$SECRET" \
RLS_SEED_PG_URL="$DB_URL" \
  npx vitest run --config vitest.rls.config.ts "$@"
