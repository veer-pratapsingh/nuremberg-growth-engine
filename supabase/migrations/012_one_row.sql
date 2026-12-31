-- One company is one row in the pipeline, also when our letter brings it to the calculator. Otherwise as in 010.
create or replace function capture_lead(p jsonb) returns jsonb language plpgsql set search_path = public as $$
declare i bigint; tok text := encode(sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'utf8')), 'hex'); c jsonb;
  co bigint := (select id from companies where code = p->>'code');
  step text := case when jsonb_array_length(coalesce(p->'consents', '[]')) > 0
    then 'Wait until ' || (p->>'name') || ' confirms by email, then contact within 24 hours' else 'Do not contact: ' || (p->>'name') || ' asked only for the result' end;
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
  -- someone we wrote to keeps their one row; a closed or booked deal is not reopened by a second visit
  update pipeline set inbound_id = i, status = 'new lead', next_step = step, due_on = null
    where company_id = co and inbound_id is null and status !~ '^(qualified|closed)';
  if not found then insert into pipeline (inbound_id, name, origin, status, next_step) values (i, p->>'company', 'inbound', 'new lead', step); end if;
  return jsonb_build_object('id', i, 'token', tok);
end $$;
