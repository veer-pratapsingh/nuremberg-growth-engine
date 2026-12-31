"""The release graph end to end on the local database: held, released, blocked, refused. No model calls."""
import pytest
from engine.common.db import one, pool, q
from engine.graphs import outreach

@pytest.fixture()
def setup(monkeypatch, tmp_path):
    from langgraph.checkpoint.memory import MemorySaver
    monkeypatch.setattr(outreach, "OUT", tmp_path); monkeypatch.setattr(outreach, "letter_pdf", lambda r, f: f.write_text("pdf"))
    q("insert into auth.users (id) values ('00000000-0000-0000-0000-00000000000a') on conflict do nothing")
    ids = []
    for n in ("a", "b"):
        c = one("insert into companies (domain,name,city) values (%s,%s,'Teststadt') returning id", f"release-{n}.test", f"Release {n}")["id"]; ids.append(c)
        for step, ch in ((1, "letter"), (3, "email")): q("insert into sequences (company_id,step,day,channel,persona,body) values (%s,%s,0,%s,'hr','x')", c, step, ch)
    # the worker sees every draft in the database; this test must only see its own
    real = outreach.q; monkeypatch.setattr(outreach, "q", lambda s, *a: [r for r in real(s, *a) if one("select company_id c from sequences where id=%s", r["id"])["c"] in ids] if s.startswith("select id, status, note") else real(s, *a))
    yield ids, outreach.build_release(MemorySaver())
    q("delete from companies where id = any(%s)", ids)

def approve(cid):
    with pool().connection() as c, c.transaction():
        c.execute("select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', true)"); c.execute("update sequences set status='approved' where company_id=%s", (cid,))
def state(cid): return {r["channel"]: (r["status"], r["note"]) for r in q("select channel,status,note from sequences where company_id=%s", cid)}

def test_four_outcomes(setup):
    (a, b), g = setup
    outreach.advance(g); assert state(a)["letter"][0] == "draft"                                    # nobody approved: nothing moves
    approve(a); outreach.advance(g); s = state(a)
    assert s["letter"][0] == "outbox" and s["email"][0] == "approved" and "no confirmed consent" in s["email"][1]
    q("insert into consents (company_id,channel,text,version,source,confirmed_at) values (%s,'email','t','v','test',now())", a)
    outreach.advance(g); assert state(a)["email"][0] == "outbox"                                    # consent arrives: the waiting graph continues
    q("insert into suppression (company_id,reason) values (%s,'objected')", b); approve(b); outreach.advance(g); outreach.advance(g)
    assert state(b)["letter"] == ("rejected", "closed: company objected to contact")

def test_new_run_keeps_what_a_person_edited_or_rejected(setup):
    (a, _), _ = setup
    q("update sequences set edited_at=now(), body='mine' where company_id=%s and step=1", a); q("update sequences set status='rejected' where company_id=%s and step=3", a)
    t = {"subject": "S", "subject_en": "S", "body": "engine", "body_en": "engine"}; outreach.save({"company": {"id": a, "name": "A", "code": "c0de", "headcount_band": "100-249"}, "persona": "hr", "issues": {}, "texts": {k: t for k in outreach.KEYS}})
    assert [(r["step"], r["body"].split("\n")[0], r["status"]) for r in q("select step, body, status from sequences where company_id=%s order by step", a)] == [(1, "mine", "draft"), (2, "engine", "draft"), (3, "x", "rejected"), (4, "engine", "draft"), (5, "engine", "draft")]

def test_reader_and_city_can_be_chosen(setup):
    (a, _), _ = setup; q("update companies set contact_name='Eva Muster', contact_role='HR Managerin', headcount_band='100-249' where id=%s", a)
    own, cfo = outreach.about(a), outreach.about(a, **outreach.chosen("cfo")); new = outreach.about(a, **outreach.chosen({"label": "Betriebsrat", "cares": "faire Pausen"}))
    assert own["persona"] == "hr" and "Eva Muster" in own["facts"] and "150 Personen" in own["facts"] and "1.080" in own["numbers"] and "in Teststadt" in own["facts"] and "Nürnberg" not in own["facts"]
    assert "Eva Muster" not in cfo["facts"] and cfo["reader"]["label"] == "CFO / Finance" and new["persona"] == "Betriebsrat" and new["reader"]["cares"] == ["faire Pausen"]
    for bad in ("king", {"label": "x"}):
        with pytest.raises(ValueError): outreach.chosen(bad)
def test_street(): assert outreach.street("Weg 1a, 90402 N") == "Weg 1a, 90402 N" and outreach.street("90402 N") == "[Straße ergänzen], 90402 N" and outreach.street(None) == "[Straße ergänzen]"

def test_edited_text_is_checked_again(setup, monkeypatch):
    (a, _), _ = setup; i = one("select id from sequences where company_id=%s and step=1", a)["id"]
    q("update sequences set check_result='changed by hand', subject='S', body='Siemens isst schon mit.' where id=%s", i); real = outreach.q
    monkeypatch.setattr(outreach, "q", lambda s, *p: [r for r in real(s, *p) if r["id"] == i] if "check_result='changed by hand' order" in s else real(s, *p))
    monkeypatch.setattr(outreach.llm, "ask", lambda schema, *_, **k: schema(unsupported=[outreach.Claim(draft="letter", claim="Siemens is a customer")]) if schema is outreach.Verdict else schema(subject="S", body="Siemens already eats with us."))
    assert outreach.recheck() == 1; r = one("select check_result, body_en from sequences where id=%s", i)
    assert "Siemens is a customer" in r["check_result"] and r["body_en"] == "S\n\nSiemens already eats with us."

def test_only_the_first_sentence_may_start_lower_case():
    from engine.graphs.outreach import tidy
    assert tidy("Guten Tag A B,\n\nBei Ihnen.\n\ngern mehr.\n") == "Guten Tag A B,\n\nbei Ihnen.\n\nGern mehr."
