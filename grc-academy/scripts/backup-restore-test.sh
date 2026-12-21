#!/usr/bin/env bash
# Backup and recovery test against the LOCAL Supabase stack:
#   1. take a pg_dump (custom format) of the local database,
#   2. restore it into a new, empty database on the same server,
#   3. compare row counts of every table, RLS flags, policies, functions and a content checksum,
#   4. run the full pgTAP suite (RLS, tenant isolation, business rules) against the restored copy,
#   5. drop the copy.
# pg_cron is skipped in the copy (it can run in only one database per server); its schedules are
# compared from the dump's table of contents instead.
# Run it on a freshly reset database (npm run db:reset): the pgTAP suite expects the seed data.
set -euo pipefail
cd "$(dirname "$0")/.."
CONTAINER="${DB_CONTAINER:-supabase_db_grc-academy}"
SRC_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
COPY_DB="restore_check"
COPY_URL="postgresql://postgres:postgres@127.0.0.1:54322/$COPY_DB"
DUMP="/tmp/grc-academy-restore-test.dump"
in_db() { docker exec -i "$CONTAINER" "$@"; }

echo "== 1. Backup"
in_db pg_dump -U supabase_admin --format=custom --file="$DUMP" postgres
in_db sh -c "ls -l $DUMP | awk '{print \"   dump size: \" \$5 \" bytes\"}'"

echo "== 2. Restore into a new database '$COPY_DB'"
psql "$SRC_URL" -X -q -c "drop database if exists $COPY_DB" -c "create database $COPY_DB"
in_db sh -c "pg_restore -l $DUMP | grep -v -E 'pg_cron| cron |SCHEMA cron' > /tmp/restore.list"
cron_jobs=$(in_db sh -c "pg_restore -l $DUMP | grep -c 'TABLE DATA cron job ' || true")
# Restore with error tolerance off: any failure aborts the test.
in_db pg_restore -U supabase_admin --exit-on-error --single-transaction -L /tmp/restore.list -d "$COPY_DB" "$DUMP"

echo "== 3. Compare source and restored copy"
compare_sql=$(cat <<'SQL'
select 'rows ' || n.nspname || '.' || c.relname || ' = ' ||
       (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where c.relkind = 'r' and n.nspname in ('public', 'private', 'auth', 'storage')
union all
select 'rls ' || n.nspname || '.' || c.relname || ' = ' || c.relrowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and n.nspname in ('public', 'storage')
union all
select 'policies = ' || count(*) from pg_policies where schemaname in ('public', 'storage')
union all
select 'functions = ' || count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
union all
select 'certificates md5 = ' || coalesce(md5(string_agg(certificate_no || holder_name || status, ',' order by certificate_no)), '-') from public.certificates
union all
select 'audit md5 = ' || coalesce(md5(string_agg(id::text || action, ',' order by id)), '-') from public.audit_logs
order by 1;
SQL
)
psql "$SRC_URL" -X -q -tA -c "$compare_sql" > /tmp/grc-src.txt
psql "$COPY_URL" -X -q -tA -c "$compare_sql" > /tmp/grc-copy.txt
if ! diff -u /tmp/grc-src.txt /tmp/grc-copy.txt; then
  echo "FAIL: restored copy differs from the source"; exit 1
fi
echo "   $(grep -c '^rows' /tmp/grc-src.txt) tables, $(awk -F' = ' '/^rows/{s+=$2} END{print s}' /tmp/grc-src.txt) rows, $(grep '^policies' /tmp/grc-src.txt), $(grep '^functions' /tmp/grc-src.txt): identical"
echo "   pg_cron job rows in the dump: $cron_jobs (restored by the platform backup or by re-applying migrations)"

echo "== 4. pgTAP suite against the restored copy"
DB_URL="$COPY_URL" bash scripts/test-db.sh

echo "== 5. Clean up"
psql "$SRC_URL" -X -q -c "drop database $COPY_DB"
in_db rm -f "$DUMP" /tmp/restore.list
echo "Backup and restore test passed."
