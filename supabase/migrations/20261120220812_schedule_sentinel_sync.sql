-- Weekly Sentinel-2 reference scene (RF-11). Visual only: never feeds the
-- evaporation calculation. The sentinel-sync Edge Function picks the clearest
-- scene of each ISO week (cloud measured over the lake outline) and stores it.

comment on table public.sentinel_scenes is
  'One Sentinel-2 L2A scene per ISO week (metadata.week_start), visual reference only. '
  'usable = false keeps weeks whose best scene was too cloudy over the lake.';

create index sentinel_scenes_week_idx on public.sentinel_scenes ((metadata ->> 'week_start'));

-- Mondays 11:30 UTC: re-reads the last 8 days, so a scene published late still
-- lands in its week.
select cron.schedule(
  'sentinel-sync',
  '30 11 * * 1',
  $$select private.invoke_edge_function('sentinel-sync')$$
);
