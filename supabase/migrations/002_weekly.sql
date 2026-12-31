-- Every Monday 06:00 UTC: queue a rerun for each city that has been run before. The worker picks it up.
create extension if not exists pg_cron;
select cron.schedule('weekly-leads', '0 6 * * 1', $$
  insert into public.runs (kind, params)
  select distinct on (params->>'city') 'leads', params from public.runs
  where kind = 'leads' and status = 'done' order by params->>'city', id desc $$);
