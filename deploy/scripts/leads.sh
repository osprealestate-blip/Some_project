#!/usr/bin/env bash
# Owner's view of the "check my property" requests, newest first. Run on the server from deploy/:
#   scripts/leads.sh            last 50
#   scripts/leads.sh 200        last 200
#   scripts/leads.sh done 12    mark request 12 as handled
# These rows are personal data: do not paste them into chats, tickets or the repository.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${1:-}" = "done" ]; then
  docker compose exec -T db psql -U dpi -d dpi -v ON_ERROR_STOP=1 -c "update leads set handled_at = now() where id = ${2:?id}::bigint"
  exit 0
fi
n="${1:-50}"
docker compose exec -T db psql -U dpi -d dpi -v ON_ERROR_STOP=1 -x -c \
  "select id, created_at at time zone 'Asia/Dubai' as dubai_time, property, name, contact_kind, contact, note, handled_at is not null as handled from leads order by id desc limit ${n}::int"
