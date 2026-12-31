-- Everything a reviewer needs from the website alone: a reviewer role with daily limits, weights that can be edited, one worker at a time.
alter table profiles drop constraint profiles_role_check;
alter table profiles add constraint profiles_role_check check (role in ('admin','approver','reviewer','viewer'));

create table settings (                                                     -- file_value: what the worker read from config/. value: what a person changed in the dashboard
  name text primary key, file_value jsonb not null, value jsonb, updated_at timestamptz not null default now());
create table worker (id int primary key default 1 check (id = 1), owner text not null default '', place text not null default '', beat timestamptz not null default 'epoch');
insert into worker default values;
create table call_starts (id bigint generated always as identity primary key, user_id uuid not null, at timestamptz not null default now());

do $$ declare t text; begin
  foreach t in array array['settings','worker','call_starts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  foreach t in array array['settings','worker'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "team reads" on public.%I for select to authenticated using (my_role() is not null)', t);
    execute format('create policy "engine works" on public.%I for all to engine_worker using (true) with check (true)', t);
  end loop;
end $$;
grant select, insert (name, file_value), update (file_value) on settings to engine_worker;
grant select, update on worker to engine_worker;

grant update (value) on settings to authenticated;
create policy "deciders tune" on settings for update to authenticated using (my_role() in ('admin','approver','reviewer') and name = 'scoring');
alter policy "approvers decide" on sequences using (my_role() in ('admin','approver','reviewer'));
alter policy "approvers start runs" on runs with check (my_role() in ('admin','approver','reviewer'));

-- Checks every requested run. Reviewers also get small runs, a daily limit, and no way to overwrite the batch of 30 creatives.
create function guard_run() returns trigger language plpgsql security definer set search_path = public as $$
declare who uuid := auth.uid(); p jsonb := new.params; n int; most int := case when new.kind = 'rescore' then 50 else 10 end;
begin
  if p->>'city' ~ '[/\\<>{}"]' or length(p->>'city') > 60 then raise exception 'That is not a city name'; end if;     -- it becomes part of a file name
  if who is null or (select role from profiles where user_id = who) is distinct from 'reviewer' then return new; end if;
  perform pg_advisory_xact_lock(hashtext('runs ' || who));
  select count(*) into n from runs where requested_by = who and created_at > now() - interval '1 day' and (kind = 'rescore') = (new.kind = 'rescore');
  if n >= most then raise exception 'Daily limit reached: % of these runs in 24 hours', most; end if;
  new.params := case new.kind
    when 'leads' then jsonb_build_object('city', p->>'city', 'radius_km', least(coalesce((p->>'radius_km')::int, 25), 50), 'limit', least(greatest(coalesce((p->>'limit')::int, 10), 1), 20))
    when 'outreach' then jsonb_build_object('city', p->>'city', 'limit', least(greatest(coalesce((p->>'limit')::int, 10), 1), 10))
    when 'rescore' then jsonb_build_object('city', p->>'city')
    when 'creatives' then jsonb_build_object('brief', jsonb_build_object('persona', left(p#>>'{brief,persona}', 40), 'angle', left(p#>>'{brief,angle}', 40), 'hook', left(p#>>'{brief,hook}', 120), 'format', left(p#>>'{brief,format}', 20)))
  end;
  if new.params is null then raise exception 'Reviewers cannot start this task'; end if;
  if new.kind = 'creatives' and p#>>'{brief,hook}' is null then raise exception 'Reviewers make one creative at a time'; end if;
  return new;
end $$;
revoke execute on function guard_run() from public, anon, authenticated;
create trigger guard_run before insert on runs for each row execute function guard_run();

-- Simulated calls cost voice credits: five a day for a reviewer. Only the server may ask.
create function start_call(who uuid) returns boolean language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('calls ' || who));
  if (select role from profiles where user_id = who) = 'reviewer' and (select count(*) from call_starts where user_id = who and at > now() - interval '1 day') >= 5 then return false; end if;
  insert into call_starts (user_id) values (who); return true;
end $$;
revoke execute on function start_call(uuid) from public, anon, authenticated;
grant execute on function start_call(uuid) to service_role;
