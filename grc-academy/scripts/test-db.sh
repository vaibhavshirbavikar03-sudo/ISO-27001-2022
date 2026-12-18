#!/usr/bin/env bash
# Run the pgTAP database tests (RLS / tenant isolation) against the local Supabase database.
# Requires `npm run db:start` (and a fresh `npm run db:reset` so seed data is present).
set -euo pipefail
DB_URL="${DB_URL:-postgresql://postgres:postgres@127.0.0.1:54322/postgres}"
cd "$(dirname "$0")/.."
status=0
for f in supabase/tests/*.test.sql; do
  out=$(psql "$DB_URL" -X -q -t -A -v ON_ERROR_STOP=1 -f "$f" 2>&1) || status=1
  passed=$(grep -c '^ok' <<<"$out" || true)
  failed=$(grep -c '^not ok' <<<"$out" || true)
  echo "$f: $passed passed, $failed failed"
  if [[ $failed -gt 0 || $status -ne 0 ]]; then
    grep -E '^(not ok|#)|ERROR' <<<"$out" || true
    status=1
  fi
done
exit $status
