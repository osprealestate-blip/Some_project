-- Developers: who developed each project, from the DLD Projects file (developer_id) and, when available, the DLD
-- Developers register. Public, company-level only: no people, no unit data. Written by `dpi link-developers --apply`.
--
-- A developer row exists only when its DLD developer id could be named from a DLD file. `developer_dld_id` on a project
-- is kept even when the id has no name yet, so the link is ready the day the register is loaded.
-- The DLD Projects file's own developer *name* column repeats the master developer on every row, so it is stored apart
-- as `master_developer_name` and never shown as "the developer".
alter table developers drop constraint if exists developers_name_key;
alter table developers add column if not exists slug text;
alter table developers add column if not exists name_ar text;            -- as filed by DLD
alter table developers add column if not exists name_en text;            -- from the reviewed alias file only
alter table developers add column if not exists source text;             -- where the name comes from
alter table developers add column if not exists source_date date;
create unique index if not exists developers_slug on developers (slug);
create unique index if not exists developers_dld_id on developers (dld_id);

alter table projects add column if not exists developer_dld_id text;
alter table projects add column if not exists master_developer_dld_id text;
alter table projects add column if not exists master_developer_name text;   -- as filed (Arabic); the master, not the builder
alter table projects add column if not exists developer_link_date date;       -- date of the DLD Projects file used
create index if not exists projects_developer on projects (developer_id);
