-- Santa Juana evaporation prototype: initial schema.
--
-- Principles (Solemne I, sections 3 and 5):
--   * Raw observations are kept apart from derived estimates.
--   * A missing value is a missing row or NULL, never zero.
--   * Every day has an explicit status; not-evaluable days carry a reason.
--   * Every estimate stores its inputs, model version and run (reproducible).
--   * The public reads only; writes happen server-side with the secret key.

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------

create table public.stations (
  id smallint generated always as identity primary key,
  dga_code text not null unique,
  name text not null,
  kind text not null check (kind in ('meteo', 'elevation')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

comment on table public.stations is 'DGA stations used as data sources.';

create table public.area_curve (
  version text not null,
  elevation_m numeric(6, 2) not null,
  area_m2 double precision not null check (area_m2 > 0),
  primary key (version, elevation_m)
);

comment on table public.area_curve is
  'Elevation-area curve A(H) from the JVRH bathymetry. Interpolated linearly, never extrapolated.';

create table public.model_versions (
  id text primary key,
  alpha numeric(4, 3) not null check (alpha > 0),
  water_albedo numeric(4, 3) not null check (water_albedo between 0 and 1),
  soil_heat_flux_mj numeric(5, 2) not null default 0,
  area_curve_version text not null,
  min_elevation_m numeric(6, 2) not null,
  max_elevation_m numeric(6, 2) not null,
  is_current boolean not null default false,
  valid_from date not null,
  notes text,
  created_at timestamptz not null default now(),
  check (min_elevation_m < max_elevation_m)
);

comment on table public.model_versions is 'Priestley-Taylor parameters for each calculation version.';

-- Only one version can be the one shown on the site.
create unique index model_versions_single_current on public.model_versions (is_current)
  where is_current;

-- ---------------------------------------------------------------------------
-- Process log
-- ---------------------------------------------------------------------------

create table public.pipeline_runs (
  id bigint generated always as identity primary key,
  task text not null
    check (task in ('ingest_meteo', 'ingest_elevation', 'compute_daily', 'sentinel_sync')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running'
    check (status in ('running', 'ok', 'warning', 'failed')),
  records integer check (records >= 0),
  message text,
  detail jsonb not null default '{}'::jsonb,
  check (finished_at is null or finished_at >= started_at),
  check ((status = 'running') = (finished_at is null))
);

comment on table public.pipeline_runs is 'One row per scheduled job execution (ingestion, calculation, satellite sync).';

create index pipeline_runs_started_at_idx on public.pipeline_runs (started_at desc);
create index pipeline_runs_task_started_at_idx on public.pipeline_runs (task, started_at desc);

-- ---------------------------------------------------------------------------
-- Raw observations
-- ---------------------------------------------------------------------------

create table public.observations (
  date date not null,
  station_id smallint not null references public.stations (id),
  variable text not null check (variable in (
    'solar_radiation',     -- MJ/m2/day
    'air_temp_min',        -- degC
    'air_temp_max',        -- degC
    'air_temp_mean',       -- degC
    'relative_humidity',   -- %
    'air_pressure',        -- kPa
    'reservoir_elevation'  -- m a.s.l.
  )),
  value double precision not null,
  unit text not null,
  source text not null default 'DGA',
  fetched_at timestamptz not null default now(),
  run_id bigint references public.pipeline_runs (id) on delete set null,
  primary key (date, station_id, variable)
);

comment on table public.observations is
  'Daily values as received from the source. Stored unvalidated; quality control happens in the daily calculation.';

create index observations_run_id_idx on public.observations (run_id);

-- ---------------------------------------------------------------------------
-- Derived daily estimates
-- ---------------------------------------------------------------------------

create table public.daily_estimates (
  date date not null,
  model_version text not null references public.model_versions (id),
  status text not null check (status in ('evaluated', 'not_evaluable')),
  reason text,
  -- Inputs used, copied so the result can be reproduced.
  solar_radiation double precision,
  air_temp_min double precision,
  air_temp_max double precision,
  air_temp_mean double precision,
  relative_humidity double precision,
  air_pressure double precision,
  reservoir_elevation double precision,
  net_radiation double precision,
  -- Results.
  evaporation_mm double precision,
  area_m2 double precision check (area_m2 > 0),
  volume_m3 double precision,
  run_id bigint references public.pipeline_runs (id) on delete set null,
  computed_at timestamptz not null default now(),
  primary key (date, model_version),
  constraint daily_estimates_evaluated_complete check (
    status <> 'evaluated'
    or (evaporation_mm is not null and area_m2 is not null and volume_m3 is not null and reason is null)
  ),
  constraint daily_estimates_not_evaluable_explained check (
    status <> 'not_evaluable'
    or (reason is not null and evaporation_mm is null and volume_m3 is null)
  ),
  -- V = E/1000 * A(H), with half a cubic metre of rounding tolerance.
  constraint daily_estimates_volume_consistent check (
    volume_m3 is null
    or abs(volume_m3 - evaporation_mm / 1000.0 * area_m2) <= 0.5
  )
);

comment on table public.daily_estimates is
  'One row per civil day (America/Santiago) and model version. Missing data is NULL, never zero.';

create index daily_estimates_model_date_idx on public.daily_estimates (model_version, date);
create index daily_estimates_run_id_idx on public.daily_estimates (run_id);

-- ---------------------------------------------------------------------------
-- Satellite reference (does not feed the calculation)
-- ---------------------------------------------------------------------------

create table public.sentinel_scenes (
  id bigint generated always as identity primary key,
  acquired_on date not null,
  satellite text not null check (satellite in ('S2A', 'S2B', 'S2C')),
  cloud_pct numeric(5, 2) check (cloud_pct between 0 and 100),
  usable boolean not null,
  storage_path text,
  metadata jsonb not null default '{}'::jsonb,
  run_id bigint references public.pipeline_runs (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (acquired_on, satellite),
  check (not usable or storage_path is not null)
);

comment on table public.sentinel_scenes is 'Sentinel-2 scenes shown as visual reference only.';

create index sentinel_scenes_acquired_on_idx on public.sentinel_scenes (acquired_on desc);
create index sentinel_scenes_run_id_idx on public.sentinel_scenes (run_id);

-- ---------------------------------------------------------------------------
-- A(H): linear interpolation inside the curve, NULL outside it
-- ---------------------------------------------------------------------------

create function public.area_at(p_elevation double precision, p_curve_version text)
returns double precision
language sql
stable
set search_path = ''
as $$
  with below as (
    select c.elevation_m::double precision as e, c.area_m2 as a
    from public.area_curve c
    where c.version = p_curve_version and c.elevation_m <= p_elevation
    order by c.elevation_m desc
    limit 1
  ),
  above as (
    select c.elevation_m::double precision as e, c.area_m2 as a
    from public.area_curve c
    where c.version = p_curve_version and c.elevation_m >= p_elevation
    order by c.elevation_m asc
    limit 1
  )
  select case
    when above.e = below.e then below.a
    else below.a + (above.a - below.a) * (p_elevation - below.e) / (above.e - below.e)
  end
  from below cross join above;
$$;

comment on function public.area_at is
  'Surface area (m2) at a given elevation; NULL when the elevation is outside the curve.';

-- ---------------------------------------------------------------------------
-- Read views for the site
-- ---------------------------------------------------------------------------

-- Every civil day from the first estimate to yesterday (Santiago time), for the
-- current model. Days without a calculation appear as not evaluable.
create view public.v_daily_series
with (security_invoker = true) as
with current_model as (
  select id from public.model_versions where is_current
),
bounds as (
  select
    min(e.date) as first_day,
    (now() at time zone 'America/Santiago')::date - 1 as last_day
  from public.daily_estimates e
  join current_model m on m.id = e.model_version
),
calendar as (
  select d::date as date
  from bounds, generate_series(bounds.first_day, bounds.last_day, interval '1 day') as d
)
select
  c.date,
  m.id as model_version,
  coalesce(e.status, 'not_evaluable') as status,
  case when e.date is null then 'Sin registro de cálculo' else e.reason end as reason,
  e.evaporation_mm,
  e.area_m2,
  e.volume_m3,
  e.reservoir_elevation,
  e.net_radiation,
  e.solar_radiation,
  e.air_temp_mean,
  e.relative_humidity,
  e.air_pressure,
  e.computed_at,
  e.run_id
from calendar c
cross join current_model m
left join public.daily_estimates e on e.date = c.date and e.model_version = m.id;

-- Monthly totals. A total is published only with at least 90 % coverage (RF-08).
create view public.v_monthly_coverage
with (security_invoker = true) as
select
  date_trunc('month', s.date)::date as month,
  count(*) as days_in_period,
  count(*) filter (where s.status = 'evaluated') as evaluated_days,
  round(100.0 * count(*) filter (where s.status = 'evaluated') / count(*), 1) as coverage_pct,
  count(*) filter (where s.status = 'evaluated') >= 0.9 * count(*) as coverage_ok,
  sum(s.evaporation_mm) filter (where s.status = 'evaluated') as evaporation_mm_evaluated,
  sum(s.volume_m3) filter (where s.status = 'evaluated') as volume_m3_evaluated,
  case
    when count(*) filter (where s.status = 'evaluated') >= 0.9 * count(*)
      then sum(s.volume_m3) filter (where s.status = 'evaluated')
  end as volume_m3_published
from public.v_daily_series s
group by 1;

-- Consecutive not-evaluable days grouped into gaps.
create view public.v_gaps
with (security_invoker = true) as
with missing as (
  select
    s.date,
    s.reason,
    s.date - (row_number() over (order by s.date))::integer as grp
  from public.v_daily_series s
  where s.status = 'not_evaluable'
)
select
  min(date) as start_date,
  max(date) as end_date,
  count(*) as days,
  string_agg(distinct reason, ' · ') as reasons
from missing
group by grp;

-- ---------------------------------------------------------------------------
-- Access: public read-only, writes only with the secret key (bypasses RLS)
-- ---------------------------------------------------------------------------

alter table public.stations enable row level security;
alter table public.area_curve enable row level security;
alter table public.model_versions enable row level security;
alter table public.pipeline_runs enable row level security;
alter table public.observations enable row level security;
alter table public.daily_estimates enable row level security;
alter table public.sentinel_scenes enable row level security;

create policy "Public read" on public.stations for select to anon, authenticated using (true);
create policy "Public read" on public.area_curve for select to anon, authenticated using (true);
create policy "Public read" on public.model_versions for select to anon, authenticated using (true);
create policy "Public read" on public.pipeline_runs for select to anon, authenticated using (true);
create policy "Public read" on public.observations for select to anon, authenticated using (true);
create policy "Public read" on public.daily_estimates for select to anon, authenticated using (true);
create policy "Public read" on public.sentinel_scenes for select to anon, authenticated using (true);

revoke all on
  public.stations, public.area_curve, public.model_versions, public.pipeline_runs,
  public.observations, public.daily_estimates, public.sentinel_scenes,
  public.v_daily_series, public.v_monthly_coverage, public.v_gaps
from anon, authenticated;

grant select on
  public.stations, public.area_curve, public.model_versions, public.pipeline_runs,
  public.observations, public.daily_estimates, public.sentinel_scenes,
  public.v_daily_series, public.v_monthly_coverage, public.v_gaps
to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage: public bucket for Sentinel-2 images
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sentinel', 'sentinel', true, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Seed reference data (Solemne I, section 5 and section 8)
-- ---------------------------------------------------------------------------

insert into public.stations (dga_code, name, kind) values
  ('03820004-6', 'Embalse Santa Juana · meteorología', 'meteo'),
  ('03820005-4', 'Embalse Santa Juana · cota', 'elevation');

insert into public.model_versions (
  id, alpha, water_albedo, soil_heat_flux_mj, area_curve_version,
  min_elevation_m, max_elevation_m, is_current, valid_from, notes
) values (
  'PT-1.0', 1.26, 0.08, 0, 'JVRH',
  622.0, 653.4, true, '2025-11-01',
  'Priestley-Taylor; Rn per FAO-56; G assumed 0; A(H) from JVRH bathymetry, no extrapolation.'
);
