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

def test_only_the_first_sentence_may_start_lower_case():
    from engine.graphs.outreach import tidy
    assert tidy("Guten Tag A B,\n\nBei Ihnen.\n\ngern mehr.\n") == "Guten Tag A B,\n\nbei Ihnen.\n\nGern mehr."
