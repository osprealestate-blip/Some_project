-- Plot and building facts from the DLD land registry and buildings exports (27 Nov 2026).
-- tenure: 'freehold' when DLD marks every matched plot is_free_hold = 1, 'non_freehold' when every plot is 0
-- (this covers leasehold and other non-freehold land; DLD does not say which). null = unknown or plots disagree.
-- plot_area_sqm: DLD actual_area of the single registered plot with this land number (null when the number has
-- several sub-plots or the value is implausible). Written by `dpi import-plot-facts --apply`. Public, aggregate only.
alter table buildings add column if not exists tenure text check (tenure in ('freehold', 'non_freehold'));
alter table buildings add column if not exists plot_area_sqm real;
alter table buildings add column if not exists elevator_count int;
alter table buildings add column if not exists plot_facts_date date;   -- date of the DLD export the facts come from
