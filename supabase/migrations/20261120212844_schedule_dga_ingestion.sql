-- Daily DGASAT ingestion (CU-05): pg_cron calls the ingest-dga Edge Function
-- through pg_net. The shared secret lives in Vault under "ingest_secret" and
-- is created outside migrations, so it never reaches git.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Not exposed through the Data API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create or replace function private.invoke_dga_ingest(p_station text, p_body jsonb default '{}'::jsonb)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret
  from vault.decrypted_secrets
  where name = 'ingest_secret';

  if v_secret is null then
    raise exception 'Vault secret "ingest_secret" is missing';
  end if;

  return net.http_post(
    url := 'https://cedlmptjkyujsczsfzme.supabase.co/functions/v1/ingest-dga',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-ingest-secret', v_secret),
    body := jsonb_build_object('station', p_station) || p_body,
    timeout_milliseconds := 150000
  );
end;
$$;

revoke all on function private.invoke_dga_ingest(text, jsonb) from public, anon, authenticated;

comment on function private.invoke_dga_ingest is
  'Queues an HTTP call to the ingest-dga Edge Function. The result is logged in pipeline_runs.';

-- 09:30 / 09:45 UTC = 06:30 / 06:45 in Chilean summer time (05:30 / 05:45 in winter),
-- well after the 02:00 publication margin. Each run re-reads the last 7 days.
select cron.schedule('ingest-dga-meteo', '30 9 * * *', $$select private.invoke_dga_ingest('meteo')$$);
select cron.schedule('ingest-dga-elevation', '45 9 * * *', $$select private.invoke_dga_ingest('elevation')$$);
