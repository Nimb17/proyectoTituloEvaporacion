-- Daily Priestley-Taylor calculation (RF-05/06/07).
--   * Every parameter of the method lives in model_versions (reproducibility).
--   * A(H) comes from the Junta bathymetry polynomial, applied to the DGASAT
--     level with no datum adjustment (project decision, 2026-11-20).
--   * pg_cron runs the compute-daily Edge Function after both ingestions.

-- ---------------------------------------------------------------------------
-- Model parameters
-- ---------------------------------------------------------------------------

alter table public.model_versions
  add column latent_heat_mj_kg numeric(5, 3) not null default 2.45 check (latent_heat_mj_kg > 0),
  add column latitude_deg double precision not null default -28.670723748961564
    check (latitude_deg between -90 and 90),
  add column site_altitude_m numeric(6, 1) not null default 560,
  add column cloudiness_floor boolean not null default true;

comment on column public.model_versions.site_altitude_m is
  'Altitude used for clear-sky radiation (FAO-56 eq. 37).';
comment on column public.model_versions.cloudiness_floor is
  'Clamp the FAO-56 cloudiness factor (1.35 Rs/Rso - 0.35) at 0.';

update public.model_versions
set notes = 'Priestley-Taylor (1972) for open water. Rn per FAO-56 (eq. 17, 21-24, 37-40) '
         || 'from DGASAT 03820004-6; G = 0; A(H) = derivative of the JVRH bathymetry polynomial, '
         || 'applied to the DGASAT 03820005-4 level without datum adjustment; no extrapolation '
         || 'outside 622.0-653.4 m.'
where id = 'PT-1.0';

comment on column public.daily_estimates.solar_radiation is 'Daily mean, W/m2 (as received).';
comment on column public.daily_estimates.air_pressure is 'Daily mean, mb (as received).';
comment on column public.daily_estimates.reservoir_elevation is 'Daily mean level, m (DGASAT datum).';
comment on column public.daily_estimates.net_radiation is 'Rn, MJ/m2/day.';
comment on column public.daily_estimates.evaporation_mm is 'E, mm/day.';
comment on column public.daily_estimates.area_m2 is 'A(H), m2.';
comment on column public.daily_estimates.volume_m3 is 'V = E/1000 * A(H), m3/day.';

-- ---------------------------------------------------------------------------
-- A(H): Junta bathymetry polynomial, tabulated every 0.1 m
-- ---------------------------------------------------------------------------
-- V(d) = (-0.00004 d^6 + 0.0298 d^5 - 5.9966 d^4 + 539.41 d^3 + 121.64 d^2
--         + 43386 d - 113043) / 1e6  [hm3],  d = H - 554.
-- The numerator is in m3, so its derivative dV/dH is the surface area in m2.
-- area_at() interpolates linearly between these nodes.

insert into public.area_curve (version, elevation_m, area_m2)
select
  'JVRH',
  h,
  6 * -0.00004 * power(h - 554, 5)
    + 5 * 0.0298 * power(h - 554, 4)
    + 4 * -5.9966 * power(h - 554, 3)
    + 3 * 539.41 * power(h - 554, 2)
    + 2 * 121.64 * (h - 554)
    + 43386
from generate_series(622.0::numeric, 653.4::numeric, 0.1::numeric) as h;

-- ---------------------------------------------------------------------------
-- Scheduling: generic Edge Function caller + daily calculation
-- ---------------------------------------------------------------------------

create or replace function private.invoke_edge_function(p_name text, p_body jsonb default '{}'::jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  if p_name !~ '^[a-z0-9-]+$' then
    raise exception 'Invalid function name %', p_name;
  end if;

  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'ingest_secret';

  if v_secret is null then
    raise exception 'Vault secret "ingest_secret" is missing';
  end if;

  return net.http_post(
    url := 'https://cedlmptjkyujsczsfzme.supabase.co/functions/v1/' || p_name,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ingest-secret', v_secret),
    body := p_body,
    timeout_milliseconds := 150000
  );
end;
$$;

revoke all on function private.invoke_edge_function(text, jsonb) from public, anon, authenticated;

-- 10:15 UTC: half an hour after the level ingestion. Recomputes the last 7 days,
-- matching the ingestion lookback, so revised observations flow through.
select cron.schedule(
  'compute-daily',
  '15 10 * * *',
  $$select private.invoke_edge_function('compute-daily')$$
);
