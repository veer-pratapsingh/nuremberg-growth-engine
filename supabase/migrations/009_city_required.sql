-- A person must name the city. Blank used to mean the home city, which re-read and overwrote it.
create or replace function guard_run() returns trigger language plpgsql security definer set search_path = public as $$
declare who uuid := auth.uid(); p jsonb := new.params; n int; most int := case when new.kind = 'rescore' then 50 else 10 end;
begin
  if p->>'city' ~ '[/\\<>{}"]' or length(p->>'city') > 60 then raise exception 'That is not a city name'; end if;     -- it becomes part of a file name
  if who is not null and new.kind in ('leads','outreach','rescore') and btrim(coalesce(p->>'city', '')) = '' then raise exception 'Enter a city first'; end if;      -- the engine would fall back to the home city and overwrite it
  if who is null or (select role from profiles where user_id = who) is distinct from 'reviewer' then return new; end if;
  perform pg_advisory_xact_lock(hashtext('runs ' || who));
  select count(*) into n from runs where requested_by = who and created_at > now() - interval '1 day' and (kind = 'rescore') = (new.kind = 'rescore');
  if n >= most then raise exception 'Daily limit reached: % of these runs in 24 hours', most; end if;
  new.params := case new.kind
    when 'leads' then jsonb_build_object('city', p->>'city', 'radius_km', least(coalesce((p->>'radius_km')::int, 25), 50), 'limit', least(greatest(coalesce((p->>'limit')::int, 10), 1), 20))
    when 'outreach' then jsonb_build_object('city', p->>'city', 'limit', least(greatest(coalesce((p->>'limit')::int, 10), 1), 10))
    when 'rescore' then jsonb_build_object('city', p->>'city')
    when 'creatives' then case when p->>'learn' = 'true' then '{"learn": true}'::jsonb else jsonb_build_object('brief', jsonb_build_object('persona', left(p#>>'{brief,persona}', 40), 'angle', left(p#>>'{brief,angle}', 40), 'hook', left(p#>>'{brief,hook}', 120), 'format', left(p#>>'{brief,format}', 20))) end
  end;
  if new.params is null then raise exception 'Reviewers cannot start this task'; end if;
  if new.kind = 'creatives' and new.params->>'learn' is null and p#>>'{brief,hook}' is null then raise exception 'Reviewers make one creative at a time'; end if;
  return new;
end $$;
