-- "Check my property" requests. PERSONAL DATA: this is the one table that holds contact details, typed in by the person
-- themselves (a WhatsApp number or email, an optional first name). Not part of the public data and never exposed by the
-- site: the read-only web login cannot see it (it is created apart from `grant select on all tables`, see
-- deploy/scripts/create-leads-role.sh, which gives a separate login insert-only access). The owner reads it on the server
-- with deploy/scripts/leads.sh. Minimal fields, no tracking columns (no IP, no user agent).
create table if not exists leads (
  id          bigserial primary key,
  created_at  timestamptz not null default now(),
  property    text not null check (char_length(property) between 2 and 200),  -- building name or free text
  building_slug text check (char_length(building_slug) <= 200),                -- when sent from a building page
  name        text check (char_length(name) <= 80),                            -- optional
  contact_kind text not null check (contact_kind in ('whatsapp', 'email')),
  contact     text not null check (char_length(contact) between 5 and 120),
  note        text check (char_length(note) <= 500),
  consent_at  timestamptz not null default now(),                              -- they ticked the consent line
  handled_at  timestamptz                                                      -- owner marks done
);
create index if not exists leads_created_idx on leads (created_at desc);
alter table leads enable row level security;   -- no policies: only roles that bypass RLS (admin, leads login) touch it

-- The read-only web login gets select on every new table by default (`alter default privileges`), and it bypasses row-level
-- security, so it could read this table. Take that away here. deploy/scripts/create-web-role.sh repeats it, so re-running
-- that script cannot give the access back. Guarded: the role may not exist yet when this migration runs.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'dpi_web') then
    revoke all on table leads from dpi_web;
    revoke all on sequence leads_id_seq from dpi_web;
  end if;
end $$;
