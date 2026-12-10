#!/usr/bin/env bash
# Creates (or updates) the insert-only login the website uses to store "check my property" requests (table `leads`,
# migration 0019). It can add rows and nothing else: it cannot read, change or delete any table. Run from deploy/ after
# applying db/migrations/0019_leads.sql. The read-only web login must not see the leads table: migration 0019 and create-web-role.sh revoke its access.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; . ./.env; set +a
: "${LEADS_DB_PASSWORD:?set LEADS_DB_PASSWORD in deploy/.env}"
docker compose exec -T db psql -U dpi -d dpi -v ON_ERROR_STOP=1 -v pw="$LEADS_DB_PASSWORD" <<'SQL'
select format('create role dpi_leads login') where not exists (select 1 from pg_roles where rolname = 'dpi_leads') \gexec
alter role dpi_leads password :'pw';
alter role dpi_leads bypassrls;
grant usage on schema public to dpi_leads;
revoke all on all tables in schema public from dpi_leads;
grant insert on leads to dpi_leads;
grant usage on sequence leads_id_seq to dpi_leads;
alter role dpi_leads set statement_timeout = '5s';
SQL
echo "dpi_leads ready (insert-only on leads)."
