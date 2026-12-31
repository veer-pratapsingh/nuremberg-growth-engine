import json, pytest
from test_lock import db, uri  # noqa: F401
LEAD = {"name": "Test", "company": "Beispiel GmbH", "email": "A@b.de", "headcount": 120, "inputs": {}, "result": {}, "consents": [{"channel": "email", "text": "t", "version": "1"}, {"channel": "ai_call", "text": "t", "version": "1"}]}
one = lambda db, sql, *a: db.c.execute(sql, a).fetchone()
def cap(db, **k): return one(db, "select capture_lead(%s)", json.dumps({**LEAD, **k}))[0]

def test_capture_writes_lead_consent_and_task(db):
    r = cap(db)
    assert one(db, "select email from inbound where id=%s", r["id"])[0] == "a@b.de"
    assert one(db, "select count(*), count(confirmed_at) from consents where inbound_id=%s", r["id"]) == (2, 0)
    assert task(db, r)[0].startswith("Wait until Test confirms")
def task(db, r): return one(db, "select next_step, due_on - current_date, status from pipeline where inbound_id=%s", r["id"])
def test_sales_task_follows_the_permission(db):
    assert task(db, cap(db, consents=[]))[0].startswith("Do not contact")
    r = cap(db); db.c.execute("update pipeline set next_step = next_step || ' (score 50, call first)' where inbound_id=%s", (r["id"],)); one(db, "select confirm_optin(%s)", r["token"])
    assert task(db, r) == ("Contact Test within 24 hours (score 50, call first)", 1, "new lead")
    one(db, "select withdraw_optin(%s)", r["token"]); assert task(db, r) == ("Do not contact: permission withdrawn", None, "closed: do not contact")
def test_no_consent_ticked(db): assert one(db, "select count(*) from consents where inbound_id=%s", cap(db, consents=[])["id"])[0] == 0
def test_confirm_twice_then_withdraw(db):
    t = cap(db)["token"]; f = lambda n: one(db, f"select {n}(%s)", t)[0]
    assert f("confirm_optin") == 2 and f("confirm_optin") == 2 and f("withdraw_optin") == 2 and f("confirm_optin") == 0
def test_wrong_token(db): assert one(db, "select confirm_optin('x'), withdraw_optin('x')") == (0, 0)
def test_rate_limit(db):
    for _ in range(3): cap(db)
    db.fails("select capture_lead(%s)", json.dumps(LEAD), match="rate_limited")
@pytest.mark.parametrize("role", ["anon", "approver"])
def test_public_cannot_call(db, role): db.who(role); db.fails("select capture_lead('{}')", match="permission denied")

@pytest.fixture
def pid(db): return one(db, "insert into pipeline(company_id,name,origin) values(%s,'A','outbound') returning id", db.co)[0]
def call(db, pid, cid="c1", **k): db.c.execute("select record_call(%s)", (json.dumps({"conversation_id": cid, "pipeline_id": pid, "call_status": "completed", "outcome": "tasting booked", "next_step": "Send confirmation", **k}),))
def test_call_updates_pipeline_once(db, pid):
    call(db, pid); db.c.execute("update pipeline set status='edited' where id=%s", (pid,)); call(db, pid)
    assert one(db, "select status from pipeline where id=%s", pid)[0] == "edited" and one(db, "select count(*) from calls")[0] == 1
def test_spoken_consent_unlocks_email(db, pid):
    db.approve(db.mail); db.fails("update sequences set status='outbox' where id=%s", db.mail, match="no confirmed consent")
    call(db, pid, fields={"email_consent": "yes", "email_consent_quote": "Yes, email me"}); db.c.execute("update sequences set status='outbox' where id=%s", (db.mail,))
def test_objection_in_call_blocks_company(db, pid):
    call(db, pid, outcome="do not contact"); db.approve(db.letter); db.fails("update sequences set status='outbox' where id=%s", db.letter, match="objected")
def test_silence_closes_nothing(db, pid):
    call(db, pid, call_status="no answer", outcome=None); assert one(db, "select status, (select count(*) from suppression) from pipeline where id=%s", pid) == ("call: no answer", 0)
@pytest.mark.parametrize("outcome,step,days", [("callback", "Call again next week", 7), ("callback", "Call back", 1), ("not interested", "Nothing", None)])
def test_due_date_follows_the_call(db, pid, outcome, step, days):
    call(db, pid, outcome=outcome, next_step=step); assert one(db, "select due_on - current_date from pipeline where id=%s", pid)[0] == days
def test_slots(db, pid):
    b = lambda p, s: one(db, f"select book_slot(%s, {s})", p)[0]
    other = one(db, "insert into inbound(name,company,email,headcount,inputs,result) values('a','b','c',1,'{}','{}') returning id")[0]
    p2 = one(db, "insert into pipeline(inbound_id,name,origin) values(%s,'B','inbound') returning id", other)[0]
    assert b(pid, "date_trunc('hour', now() + interval '2 days')") == "booked" and b(p2, "date_trunc('hour', now() + interval '2 days')") == "slot is taken" and b(pid, "now() - interval '1 day'") == "slot is in the past"

def test_letter_code_links_the_sign_up(db):
    code = one(db, "select code from companies where id=%s", db.co)[0]; db.c.execute("delete from pipeline where company_id=%s", (db.co,)); db.c.execute("insert into pipeline(company_id,name,origin) values(%s,'A','outbound')", (db.co,))
    r = cap(db, code=code); assert one(db, "select company_id from inbound where id=%s", r["id"])[0] == db.co and one(db, "select inbound_id, status, (select count(*) from pipeline where inbound_id=%s) from pipeline where company_id=%s", r["id"], db.co) == (r["id"], "new lead", 1)
    db.approve(db.mail); db.fails("update sequences set status='outbox' where id=%s", db.mail, match="no confirmed consent")
    one(db, "select confirm_optin(%s)", r["token"]); db.c.execute("update sequences set status='outbox' where id=%s", (db.mail,))
    assert one(db, "select company_id from inbound where id=%s", cap(db, code="guessed")["id"])[0] is None
