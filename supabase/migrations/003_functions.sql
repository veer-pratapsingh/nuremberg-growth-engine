-- Write paths for the public form and the voice agent. Only the server (service_role) may call them.
-- Each one is a single transaction: a lead is never saved without its consent and its sales task.

create function capture_lead(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare i bigint; tok text := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'utf8')), 'hex'); c jsonb;
begin
  if (select count(*) from inbound where lower(email) = lower(p->>'email') and created_at > now() - interval '1 day') >= 3
     or (select count(*) from inbound where created_at > now() - interval '1 hour') >= 60 then
    raise exception 'rate_limited';
  end if;
  insert into inbound (name, company, email, headcount, inputs, result)
    values (p->>'name', p->>'company', lower(p->>'email'), (p->>'headcount')::int, p->'inputs', p->'result') returning id into i;
  for c in select * from jsonb_array_elements(p->'consents') loop
    insert into consents (inbound_id, email, channel, text, version, source, token)
      values (i, lower(p->>'email'), c->>'channel', c->>'text', c->>'version', 'calculator', tok || '-' || (c->>'channel'));
  end loop;
  insert into pipeline (inbound_id, name, origin, status, next_step, due_on)
    values (i, p->>'company', 'inbound', 'new lead', 'Contact ' || (p->>'name') || ' within 24 hours', current_date + 1);
  return jsonb_build_object('id', i, 'token', tok);
end $$;

-- The link in the e-mail confirms every consent given in that form (double opt-in).
create function confirm_optin(tok text) returns int language plpgsql set search_path = public as $$
declare n int;
begin
  update consents set confirmed_at = now() where split_part(token, '-', 1) = tok and confirmed_at is null and withdrawn_at is null and given_at > now() - interval '30 days';
  get diagnostics n = row_count;
  if n = 0 then select count(*) into n from consents where split_part(token, '-', 1) = tok and confirmed_at is not null and withdrawn_at is null; end if;
  return n;
end $$;

create function withdraw_optin(tok text) returns int language plpgsql set search_path = public as $$
declare n int; e text;
begin
  update consents set withdrawn_at = now() where split_part(token, '-', 1) = tok and withdrawn_at is null; get diagnostics n = row_count;
  select email into e from consents where split_part(token, '-', 1) = tok limit 1;
  if e is not null then
    insert into suppression (email, company_id, reason) select e, (select company_id from inbound where lower(email) = e and company_id is not null limit 1), 'unsubscribed';
  end if;
  return n;
end $$;

create function book_slot(pid bigint, slot timestamptz) returns text language plpgsql set search_path = public as $$
begin
  if slot < now() then return 'slot is in the past'; end if;
  if exists (select 1 from pipeline where booked_slot = slot and id <> pid) then return 'slot is taken'; end if;
  update pipeline set booked_slot = slot, status = 'booked' where id = pid;
  return case when found then 'booked' else 'unknown lead' end;
end $$;

-- p: conversation_id, pipeline_id, call_status, outcome, next_step, summary, objections[], open_questions[], fields{}, transcript[], duration_secs
create function record_call(p jsonb) returns void language plpgsql set search_path = public as $$
declare pid bigint := (p->>'pipeline_id')::bigint; o text := p->>'outcome'; f jsonb := coalesce(p->'fields', '{}'); fresh boolean;
begin
  insert into calls (conversation_id, pipeline_id, call_status, outcome, next_step, summary, objections, open_questions, fields, transcript, duration_secs)
    values (p->>'conversation_id', pid, p->>'call_status', o, p->>'next_step', p->>'summary', coalesce(p->'objections','[]'), coalesce(p->'open_questions','[]'), f, coalesce(p->'transcript','[]'), (p->>'duration_secs')::int)
    on conflict (conversation_id) do nothing returning true into fresh;
  if fresh is null then return; end if;                       -- delivered twice: nothing happens twice
  update pipeline set next_step = p->>'next_step', open_questions = coalesce(p->'open_questions','[]'),
    status = case when o in ('tasting booked','demo booked') then 'qualified: ' || o when o = 'callback' then 'callback'
                  when o in ('not interested','disqualified','do not contact') then 'closed: ' || o else 'call: ' || coalesce(p->>'call_status','unknown') end
    where id = pid;
  if f->>'email_consent' = 'yes' then
    insert into consents (company_id, inbound_id, channel, text, version, source, confirmed_at)
      select company_id, inbound_id, 'email', coalesce(f->>'email_consent_quote','spoken in call'), 'voice-1', 'simulated call ' || (p->>'conversation_id'), now() from pipeline where id = pid;
  end if;
  if o = 'do not contact' then
    insert into suppression (company_id, reason) select company_id, 'objected in call' from pipeline where id = pid and company_id is not null;
  end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['capture_lead(jsonb)','confirm_optin(text)','withdraw_optin(text)','book_slot(bigint,timestamptz)','record_call(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;
