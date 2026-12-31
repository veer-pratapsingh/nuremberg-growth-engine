-- Bella&Bona growth engine. Graphs hand over through these tables only.
create table profiles (
  user_id uuid primary key references auth.users on delete cascade,
  role text not null check (role in ('admin','approver','viewer')));

create table runs (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('leads','outreach','creatives','inbound','rescore')),
  params jsonb not null default '{}',
  status text not null default 'requested' check (status in ('requested','running','done','failed')),
  progress text, counts jsonb not null default '{}', errors jsonb not null default '[]',
  searches_used int not null default 0, llm_usd numeric(8,4) not null default 0,
  requested_by uuid default auth.uid(), created_at timestamptz not null default now(),
  started_at timestamptz, finished_at timestamptz);

create table companies (
  id bigint generated always as identity primary key,
  domain text not null unique, name text not null, city text not null,      -- city = the market it was found for
  website text, address text, industry text, industry_fit text,
  headcount_band text, headcount_note text, onsite_share text, canteen text,
  contact_name text, contact_role text, contact_source text,                -- public sources only, never email or phone
  evidence jsonb not null default '{}',                                     -- field -> {quote, url}
  local_jobs int not null default 0,
  score numeric(5,1), breakdown jsonb not null default '{}', why text, rank int,
  run_id bigint references runs, updated_at timestamptz not null default now());

create table signals (
  id bigint generated always as identity primary key,
  company_id bigint not null references companies on delete cascade,
  type text not null check (type in ('hiring_office_hr','hiring_volume','office_move','benefits_or_rto')),
  detail text not null, quote text, url text, seen_on date,
  unique (company_id, type, detail));

create table suppression (
  id bigint generated always as identity primary key,
  company_id bigint references companies on delete cascade, email text, reason text,
  created_at timestamptz not null default now(), check (company_id is not null or email is not null));

create table consents (
  id bigint generated always as identity primary key,
  company_id bigint references companies on delete cascade, inbound_id bigint, email text,
  channel text not null check (channel in ('email','linkedin_message','ai_call')),
  text text not null, version text not null, source text not null,
  token text unique, given_at timestamptz not null default now(), confirmed_at timestamptz, withdrawn_at timestamptz);

create table sequences (
  id bigint generated always as identity primary key,
  company_id bigint not null references companies on delete cascade,
  step int not null, day int not null,
  channel text not null check (channel in ('letter','linkedin_note','email','linkedin_message')),
  persona text not null, subject text not null default '', body text not null, body_en text not null default '',
  check_result text not null default 'ok',
  status text not null default 'draft' check (status in ('draft','approved','rejected','outbox')),
  approved_by uuid, approved_at timestamptz, note text, file text,
  created_at timestamptz not null default now(), unique (company_id, step));

create table pipeline (
  id bigint generated always as identity primary key,
  company_id bigint unique references companies on delete cascade,
  inbound_id bigint unique, name text not null, origin text not null check (origin in ('outbound','inbound')),
  status text not null default 'new', next_step text, due_on date, booked_slot timestamptz,
  open_questions jsonb not null default '[]', updated_at timestamptz not null default now(),
  check (company_id is not null or inbound_id is not null));

create table calls (
  id bigint generated always as identity primary key,
  conversation_id text not null unique, pipeline_id bigint references pipeline on delete set null,
  call_status text, outcome text, next_step text, summary text, objections jsonb not null default '[]',
  open_questions jsonb not null default '[]', fields jsonb not null default '{}', transcript jsonb not null default '[]',
  duration_secs int, simulated boolean not null default true, created_at timestamptz not null default now());

create table inbound (
  id bigint generated always as identity primary key,
  name text not null, company text not null, email text not null, headcount int not null,
  inputs jsonb not null, result jsonb not null, company_id bigint references companies on delete set null,
  followup_status text not null default 'pending', enriched_at timestamptz, created_at timestamptz not null default now());
alter table consents add foreign key (inbound_id) references inbound on delete cascade;
alter table pipeline add foreign key (inbound_id) references inbound on delete cascade;

create table creatives (
  id text primary key, batch text not null, angle text not null, persona text not null, hook text not null, format text not null,
  copy jsonb not null default '{}', status text not null check (status in ('passed','rejected')), reason text,
  file text, url text, results jsonb, created_at timestamptz not null default now());

create index on companies (city, rank);
create index on signals (company_id);
create index on runs (status, id);

-- ---------- who may do what
create function my_role() returns text language sql stable security definer set search_path = '' as
$$ select role from public.profiles where user_id = auth.uid() $$;
revoke execute on function my_role() from public, anon;
grant execute on function my_role() to authenticated;

do $$ declare t text; begin
  foreach t in array array['profiles','runs','companies','signals','suppression','consents','sequences','pipeline','calls','inbound','creatives'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    if t <> 'profiles' then
      execute format('create policy "team reads" on public.%I for select to authenticated using (my_role() is not null)', t);
    end if;
  end loop;
end $$;

create policy "own profile" on profiles for select to authenticated using (user_id = auth.uid() or my_role() = 'admin');
grant insert, update, delete on profiles to authenticated;
create policy "admin adds"    on profiles for insert to authenticated with check (my_role() = 'admin');
create policy "admin changes" on profiles for update to authenticated using (my_role() = 'admin');
create policy "admin removes" on profiles for delete to authenticated using (my_role() = 'admin');

grant update (subject, body, status, note) on sequences to authenticated;
create policy "approvers decide" on sequences for update to authenticated using (my_role() in ('admin','approver'));

grant update (status, next_step, due_on) on pipeline to authenticated;
create policy "approvers update" on pipeline for update to authenticated using (my_role() in ('admin','approver'));

grant insert (kind, params) on runs to authenticated;
create policy "approvers start runs" on runs for insert to authenticated with check (my_role() in ('admin','approver'));

grant insert (company_id, email, reason) on suppression to authenticated;
create policy "approvers suppress" on suppression for insert to authenticated with check (my_role() in ('admin','approver'));

-- ---------- the approval lock: holds for the engine too
create function guard_sequence() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'new texts start as draft'; end if;
    new.approved_by := null; new.approved_at := null;
    return new;
  end if;
  if old.status in ('approved','outbox') and
     (new.company_id, new.channel, new.step, new.subject, new.body) is distinct from
     (old.company_id, old.channel, old.step, old.subject, old.body) then
    new.status := 'draft'; new.approved_by := null; new.approved_at := null;
  elsif new.status = 'approved' and old.status <> 'approved' then
    if auth.uid() is null then raise exception 'only a signed-in person can approve'; end if;
    new.approved_by := auth.uid(); new.approved_at := now();
  else
    if new.status = 'outbox' and old.status not in ('approved','outbox') then
      raise exception 'only approved texts can move on';
    end if;
    if new.status = 'outbox' and old.status <> 'outbox' then
      if exists (select 1 from suppression s where s.company_id = new.company_id) then
        raise exception 'company objected to contact';
      end if;
      if new.channel in ('email','linkedin_message') and not exists (
           select 1 from consents c where c.company_id = new.company_id
           and c.channel = new.channel and c.confirmed_at is not null and c.withdrawn_at is null) then
        raise exception 'no confirmed consent for this channel';
      end if;
    end if;
    new.approved_by := old.approved_by; new.approved_at := old.approved_at;
  end if;
  return new;
end $$;
create trigger guard_sequence before insert or update on sequences for each row execute function guard_sequence();

create function touch() returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create trigger touch before update on pipeline for each row execute function touch();
create trigger touch before update on companies for each row execute function touch();

-- LangGraph keeps its checkpoints here. The schema is not exposed through the API.
create schema if not exists engine;
revoke all on schema engine from public;
