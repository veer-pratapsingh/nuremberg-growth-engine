-- The engine's own login: only the tables it works on, nothing from logins, profiles or calls.
-- scripts/engine_login.py gives it a password. The approval lock (guard_sequence) holds for it too.
create role engine_worker nologin noinherit nobypassrls connection limit 12;
grant usage on schema public to engine_worker;
grant usage, create on schema engine to engine_worker;             -- LangGraph creates its checkpoint tables here
grant select, insert, update on runs, companies, sequences, pipeline, creatives to engine_worker;
grant select, insert, delete on signals to engine_worker;
grant select, update on inbound to engine_worker;
grant select, update (company_id) on consents to engine_worker;
grant select on suppression to engine_worker;
do $$ declare t text; begin
  foreach t in array array['runs','companies','sequences','pipeline','creatives','signals','inbound','consents','suppression'] loop
    execute format('create policy "engine works" on public.%I for all to engine_worker using (true) with check (true)', t);
  end loop;
end $$;
