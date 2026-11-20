-- FAO-56 actual vapour pressure (eq. 17) needs the daily minimum and maximum
-- relative humidity, not the mean. Observations keep DGASAT source units
-- (solar radiation W/m2 daily mean, pressure mb); conversion happens in the
-- daily calculation.

alter table public.observations drop constraint observations_variable_check;
alter table public.observations add constraint observations_variable_check check (variable in (
  'solar_radiation',        -- W/m2, daily mean
  'air_temp_min',           -- degC
  'air_temp_max',           -- degC
  'air_temp_mean',          -- degC
  'relative_humidity_min',  -- %
  'relative_humidity_max',  -- %
  'air_pressure',           -- mb, daily mean
  'reservoir_elevation'     -- m (DGASAT datum), daily mean
));

comment on table public.observations is
  'Daily values as received from DGASAT, in source units. Sentinels (-99/-100) are never stored. Quality control happens in the daily calculation.';

-- The views read daily_estimates, so they are rebuilt around the column change.
drop view public.v_gaps;
drop view public.v_monthly_coverage;
drop view public.v_daily_series;

alter table public.daily_estimates rename column relative_humidity to relative_humidity_min;
alter table public.daily_estimates add column relative_humidity_max double precision;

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
  e.air_temp_min,
  e.air_temp_max,
  e.air_temp_mean,
  e.relative_humidity_min,
  e.relative_humidity_max,
  e.air_pressure,
  e.computed_at,
  e.run_id
from calendar c
cross join current_model m
left join public.daily_estimates e on e.date = c.date and e.model_version = m.id;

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

revoke all on public.v_daily_series, public.v_monthly_coverage, public.v_gaps from anon, authenticated;
grant select on public.v_daily_series, public.v_monthly_coverage, public.v_gaps to anon, authenticated;
