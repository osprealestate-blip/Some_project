-- Original display names, kept by `dpi tidy-names --apply` so a tidy-up can be undone (`dpi tidy-names --undo`).
-- Names only (building and villa-cluster names); no personal data.
create table if not exists name_tidy_log (
  id         bigserial primary key,
  tbl        text not null,
  col        text not null,
  row_id     bigint not null,
  original   text not null,
  tidied     text not null,
  applied_at timestamptz not null default now()
);
create index if not exists name_tidy_log_row on name_tidy_log (tbl, col, row_id);
