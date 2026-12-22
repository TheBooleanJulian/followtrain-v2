#!/bin/sh
# Runs the access checks in a throwaway Postgres. Needs initdb, pg_ctl and psql in PG_BIN (or on PATH).
set -e
cd "$(dirname "$0")/.."
[ -n "$PG_BIN" ] && PATH="$PG_BIN:$PATH"
port=${PG_PORT:-54391}
data=$(mktemp -d)
trap 'pg_ctl -D "$data" -m immediate stop >/dev/null 2>&1; rm -rf "$data"' EXIT
initdb -D "$data" -U postgres -A trust -E UTF8 --locale=C >/dev/null
pg_ctl -D "$data" -o "-p $port -c listen_addresses=127.0.0.1" -l "$data/log" -w start >/dev/null
run() { psql -h 127.0.0.1 -p "$port" -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
run -f tests/supabase_stub.sql
grep -v 'create extension' shared_project.sql | run -o /dev/null
run -f secure_api.sql
run -f secure_api.sql   # must be safe to re-run
run -At -f tests/secure_api.test.sql | grep -v '^$'
