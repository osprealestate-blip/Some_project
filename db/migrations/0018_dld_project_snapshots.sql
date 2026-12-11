-- One row per project per DLD Projects file load. `dld_projects` keeps only the latest load; this keeps the dates of
-- every load so a "revised" note can be shown only when two dated DLD snapshots disagree. Market-level facts only.
create table if not exists dld_project_snapshots (
  project_number    text not null,
  source_date       date not null,        -- date of the Projects file this row came from
  dld_status        text not null,
  percent_completed real,
  end_date          date,
  completion_date   date,
  primary key (project_number, source_date)
);
