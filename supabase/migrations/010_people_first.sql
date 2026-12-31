-- What a person wrote, decided or said wins over what the engine assumes.
alter table sequences add column if not exists edited_at timestamptz;      -- set when a person changes a text; "Write outreach" then leaves it alone

create or replace function guard_sequence() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'new texts start as draft'; end if;
    new.approved_by := null; new.approved_at := null;
    return new;
  end if;
  if current_user = 'authenticated' and (new.subject, new.body) is distinct from (old.subject, old.body) then
    if btrim(new.body, E' \t\r\n') = '' or (old.subject <> '' and btrim(new.subject) = '') then raise exception 'Subject and text cannot be empty'; end if;
    new.edited_at := now(); new.check_result := 'changed by hand'; new.body_en := ''; new.note := null;      -- the old check and translation describe the old text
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
           select 1 from consents c where c.company_id = new.company_id and c.channel = new.channel and c.confirmed_at is not null and c.withdrawn_at is null) then
        raise exception 'no confirmed consent for this channel';
      end if;
    end if;
    new.approved_by := old.approved_by; new.approved_at := old.approved_at;
  end if;
  return new;
end $$;

-- The QR code in a letter carries this code, so a sign-up from it finds its company. It is random because a guessed one would attach a stranger's permission.
alter table companies add column if not exists code text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);

-- The sales task says whether this person may be contacted at all. Asking for a result is not permission.
create or replace function capture_lead(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare i bigint; tok text := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'utf8')), 'hex'); c jsonb;
  co bigint := (select id from companies where code = p->>'code');
begin
  if (select count(*) from inbound where lower(email) = lower(p->>'email') and created_at > now() - interval '1 day') >= 3
     or (select count(*) from inbound where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited';
  end if;
  insert into inbound (company_id, name, company, email, headcount, inputs, result)
    values (co, p->>'name', p->>'company', lower(p->>'email'), (p->>'headcount')::int, p->'inputs', p->'result') returning id into i;
  for c in select * from jsonb_array_elements(p->'consents') loop
    insert into consents (company_id, inbound_id, email, channel, text, version, source, token)
      values (co, i, lower(p->>'email'), c->>'channel', c->>'text', c->>'version', 'calculator', tok || '-' || (c->>'channel'));
  end loop;
  insert into pipeline (inbound_id, name, origin, status, next_step)
    values (i, p->>'company', 'inbound', 'new lead', case when jsonb_array_length(coalesce(p->'consents', '[]')) > 0
      then 'Wait until ' || (p->>'name') || ' confirms by email, then contact within 24 hours' else 'Do not contact: ' || (p->>'name') || ' asked only for the result' end);
  update pipeline set status = 'answered the letter', next_step = 'See the sign-up of ' || (p->>'name') || ' under Calculator', due_on = current_date + 1 where company_id = co;
  return jsonb_build_object('id', i, 'token', tok);
end $$;

create or replace function confirm_optin(tok text) returns int language plpgsql set search_path = public as $$
declare n int;
begin
  update consents set confirmed_at = now() where split_part(token, '-', 1) = tok and confirmed_at is null and withdrawn_at is null and given_at > now() - interval '30 days';
  get diagnostics n = row_count;
  if n = 0 then select count(*) into n from consents where split_part(token, '-', 1) = tok and confirmed_at is not null and withdrawn_at is null; return n; end if;
  update pipeline p set next_step = 'Contact ' || i.name || ' within 24 hours' || coalesce(substring(p.next_step from ' \(score .*\)$'), ''), due_on = current_date + 1
    from inbound i where i.id = p.inbound_id and p.status = 'new lead' and i.id = (select inbound_id from consents where split_part(token, '-', 1) = tok limit 1);
  return n;
end $$;

create or replace function withdraw_optin(tok text) returns int language plpgsql set search_path = public as $$
declare n int; c consents;
begin
  update consents set withdrawn_at = now() where split_part(token, '-', 1) = tok and withdrawn_at is null; get diagnostics n = row_count;
  if n = 0 then select count(*) into n from consents where split_part(token, '-', 1) = tok; return n; end if;      -- 0 only for an unknown link
  select * into c from consents where split_part(token, '-', 1) = tok limit 1;
  insert into suppression (email, company_id, reason) select c.email, (select company_id from inbound where lower(email) = c.email and company_id is not null limit 1), 'unsubscribed';
  update pipeline set status = 'closed: do not contact', next_step = 'Do not contact: permission withdrawn', due_on = null where inbound_id = c.inbound_id;
  return n;
end $$;

create or replace function record_call(p jsonb) returns void language plpgsql set search_path = public as $$
declare pid bigint := (p->>'pipeline_id')::bigint; o text := p->>'outcome'; f jsonb := coalesce(p->'fields', '{}'); fresh boolean;
begin
  insert into calls (conversation_id, pipeline_id, call_status, outcome, next_step, summary, objections, open_questions, fields, transcript, duration_secs)
    values (p->>'conversation_id', pid, p->>'call_status', o, p->>'next_step', p->>'summary', coalesce(p->'objections','[]'), coalesce(p->'open_questions','[]'), f, coalesce(p->'transcript','[]'), (p->>'duration_secs')::int)
    on conflict (conversation_id) do nothing returning true into fresh;
  if fresh is null then return; end if;                       -- delivered twice: nothing happens twice
  update pipeline set next_step = p->>'next_step', open_questions = coalesce(p->'open_questions','[]'),
    status = case when o in ('tasting booked','demo booked') then 'qualified: ' || o when o = 'callback' then 'callback'
                  when o in ('not interested','disqualified','do not contact') then 'closed: ' || o else 'call: ' || coalesce(p->>'call_status','unknown') end,
    -- shortcut: only "next week" is understood as a later date, read a date field from the call when callbacks are planned for real
    due_on = case when o in ('not interested','disqualified','do not contact') then null when o in ('tasting booked','demo booked') and booked_slot is not null then (booked_slot at time zone 'Europe/Berlin')::date
                  when p->>'next_step' ~* 'next week' then current_date + 7 else current_date + 1 end
    where id = pid;
  if f->>'email_consent' = 'yes' then
    insert into consents (company_id, inbound_id, channel, text, version, source, confirmed_at)
      select company_id, inbound_id, 'email', coalesce(f->>'email_consent_quote','spoken in call'), 'voice-1', 'simulated call ' || (p->>'conversation_id'), now() from pipeline where id = pid;
  end if;
  if o = 'do not contact' then
    insert into suppression (company_id, email, reason) select coalesce(x.company_id, i.company_id), i.email, 'objected in call' from pipeline x left join inbound i on i.id = x.inbound_id where x.id = pid;
  end if;
end $$;

-- A run may name its reader: a known persona, or a new one described on the spot. Otherwise as in 009.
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
    when 'outreach' then jsonb_strip_nulls(jsonb_build_object('city', p->>'city', 'limit', least(greatest(coalesce((p->>'limit')::int, 10), 1), 10),
      'persona', case jsonb_typeof(p->'persona') when 'string' then to_jsonb(left(p->>'persona', 40)) when 'object' then jsonb_build_object('label', left(p#>>'{persona,label}', 40), 'cares', left(p#>>'{persona,cares}', 160), 'objection', left(p#>>'{persona,objection}', 160), 'tone', left(p#>>'{persona,tone}', 80)) end))
    when 'rescore' then jsonb_build_object('city', p->>'city')
    when 'creatives' then case when p->>'learn' = 'true' then '{"learn": true}'::jsonb else jsonb_build_object('brief', jsonb_build_object('persona', left(p#>>'{brief,persona}', 40), 'angle', left(p#>>'{brief,angle}', 40), 'hook', left(p#>>'{brief,hook}', 120), 'format', left(p#>>'{brief,format}', 20))) end
  end;
  if new.params is null then raise exception 'Reviewers cannot start this task'; end if;
  if new.kind = 'creatives' and new.params->>'learn' is null and p#>>'{brief,hook}' is null then raise exception 'Reviewers make one creative at a time'; end if;
  return new;
end $$;

-- The confirmation code in a consent is a key. The team sees the consent, not the key.
revoke select on consents from authenticated;
grant select (id, company_id, inbound_id, email, channel, text, version, source, given_at, confirmed_at, withdrawn_at) on consents to authenticated;
