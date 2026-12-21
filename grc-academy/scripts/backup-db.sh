#!/usr/bin/env bash
# Logical backup of a GRC Academy database (schema + data, all schemas incl. auth and storage metadata).
#
#   DB_URL=postgresql://... scripts/backup-db.sh [output-dir]
#
# Writes <output-dir>/grc-academy-<UTC timestamp>.dump (pg_dump custom format) and a .sha256 file.
# Needs pg_dump of the same major version as the server (17). If the local client is older, set
# PG_DOCKER_IMAGE (e.g. postgres:17) to run pg_dump from that image instead.
# File contents in Storage are NOT in this dump: back up the bucket separately (see docs/OPERATIONS.md).
set -euo pipefail
: "${DB_URL:?Set DB_URL to the database connection string (use the direct/session connection, not the transaction pooler).}"
OUT_DIR="${1:-backups}"
mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$OUT_DIR/grc-academy-$STAMP.dump"

if [[ -n "${PG_DOCKER_IMAGE:-}" ]]; then
  docker run --rm --network host -v "$(cd "$OUT_DIR" && pwd)":/out "$PG_DOCKER_IMAGE" \
    pg_dump --format=custom --no-password --file="/out/$(basename "$FILE")" "$DB_URL"
else
  pg_dump --format=custom --no-password --file="$FILE" "$DB_URL"
fi
(cd "$OUT_DIR" && sha256sum "$(basename "$FILE")" > "$(basename "$FILE").sha256")
echo "Backup written: $FILE ($(du -h "$FILE" | cut -f1))"
