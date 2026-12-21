-- phase1088: the Mac mini reports CPU in use (0–100) instead of a load average.
-- The owner could not read "load"; the page and its 24-hour strip now show CPU %.
-- Old rows keep their load_per_core (nothing is dropped); new rows leave it null.
alter table public.host_samples add column cpu_pct real;
alter table public.host_samples alter column load_per_core drop not null;
