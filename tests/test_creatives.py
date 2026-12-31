"""Creative graph with a stubbed model: plan, rules, retry, rejection, learning loop."""
from collections import Counter
from pathlib import Path
import pytest
from engine.common import llm
from engine.common.db import one, q
from engine.graphs import creatives as C, inbound

GOOD = dict(headline="47 Nachrichten. 0 Mittagessen.", body="Jede Person bestellt selbst.", cta="Zuschuss berechnen", slides=[], lines=[])
def test_plan_has_30_briefs_in_four_formats():
    b = C.briefs(); assert len(b) == 30 and len({x["angle"] for x in b}) == 12 and len({x["id"] for x in b}) == 30 and len({x["persona"] for x in b}) == 6
    assert Counter(x["format"] for x in b) == {"static": 11, "carousel": 8, "video": 7, "postcard": 4}

@pytest.fixture()
def graph(monkeypatch, tmp_path):
    q("delete from creatives"); q("insert into companies (domain,name,city) values ('acme-werk.test','Acme Werk','T') on conflict do nothing")
    def fake(s, voice=True):
        f = tmp_path / "creatives" / f"{s['brief']['id']}.png"; f.parent.mkdir(exist_ok=True); f.write_text("x"); return {"files": [str(f)], "issues": []}
    monkeypatch.setattr(C, "OUT", tmp_path); monkeypatch.setattr(C, "render", fake); monkeypatch.setattr(C, "upload", lambda f: None); said = []
    def run(copies, look=dict(readable=True, invented_proof=False, on_brand=True, problem="")):
        it = iter(copies)
        def ask(schema, system, user, **k): said.append(user); return schema(**(next(it) if schema is C.Copy else look))
        monkeypatch.setattr(llm, "ask", ask); b = next(x for x in C.briefs() if x["id"].startswith("03_")); C.build().invoke({"brief": b, "batch": "t"}); return one("select * from creatives where id=%s", b["id"]), said
    yield run
    q("delete from creatives"); q("delete from companies where domain='acme-werk.test'")

def test_good_copy_passes(graph): assert graph([GOOD])[0]["status"] == "passed"
def test_bad_copy_is_sent_back_once_with_the_reason(graph):
    r, said = graph([{**GOOD, "body": "4,9 von 5 Sternen für unser Essen."}, GOOD]); assert r["status"] == "passed" and "REFUSED" in said[1] and "4,9" in said[1]
def test_second_failure_is_rejected_and_the_file_removed(graph, tmp_path):
    bad = {**GOOD, "body": "Auch Acme Werk bestellt bei uns."}; r, _ = graph([bad, bad]); assert r["status"] == "rejected" and "names a real company: Acme Werk" in r["reason"] and not list(tmp_path.glob("creatives/03_*"))
def test_picture_check_can_reject(graph):
    r, _ = graph([GOOD, GOOD], dict(readable=True, invented_proof=True, on_brand=True, problem="looks like a real quote")); assert r["status"] == "rejected" and r["reason"] == "looks like a real quote"

def test_next_batch_is_60_30_10():
    res = [{"angle": a, "impressions": 3000, "clicks": c} for a, c in zip("abcdefg", (60, 50, 40, 30, 20, 10, 5))]; plan = C.allocate(res, reserve=["n1", "n2", "n3"])
    assert Counter(p["why"] for p in plan) == {"winner, new variation": 18, "runner-up": 9, "new angle": 3} and {p["angle"] for p in plan if p["why"].startswith("winner")} == {"a", "b", "c"}
def test_little_data_does_not_win(): assert C.allocate([{"angle": "lucky", "impressions": 20, "clicks": 1}, *({"angle": a, "impressions": 5000, "clicks": 60} for a in "abc")])[0]["angle"] != "lucky"
def test_custom_brief():
    assert C.custom({"persona": "cfo", "angle": "canteen", "hook": "X", "format": "static"})["motif"] == "plan" and C.custom({"persona": "hr", "angle": "Neue Idee", "hook": "X", "format": "video"})["motif"] == "type"
    with pytest.raises(ValueError): C.custom({"persona": "king", "angle": "a", "hook": "X", "format": "static"})

def test_signup_is_linked_once_and_freemail_is_skipped():
    c = one("insert into companies (domain,name,city,score) values ('signup.test','Signup','T',50) returning id")["id"]; ids = [one("insert into inbound (name,company,email,headcount,inputs,result) values ('A','Signup',%s,80,'{}','{}') returning id", m)["id"] for m in ("a@signup.test", "b@gmail.com")]
    q("insert into pipeline (inbound_id,name,origin,status) values (%s,'Signup','inbound','new lead')", ids[0]); run = one("insert into runs (kind) values ('inbound') returning id")["id"]
    counts, errors = inbound.main(run, {}); got = [one("select company_id, enriched_at from inbound where id=%s", i) for i in ids]
    assert counts["linked"] >= 1 and got[0]["company_id"] == c and got[1]["company_id"] is None and all(g["enriched_at"] for g in got) and "score 50" in one("select next_step n from pipeline where inbound_id=%s", ids[0])["n"]
    q("delete from inbound where id = any(%s)", ids); q("delete from companies where id=%s", c); q("delete from runs where id=%s", run)

def test_layout_check_sees_text_leaving_its_card(tmp_path):
    b = next(x for x in C.briefs() if x["id"].startswith("06_")); c = {**GOOD, "headline": b["hook"], "body": "Jede Person bestellt einzeln über die Plattform."}
    try:
        for extra, bad in (("", False), ("<div class=s>Zeile<br>Zeile<br>Zeile<br>Zeile<br>Zeile<br>Zeile<br>Zeile<br>Zeile</div>", True)):
            html = C.H.static(b, c).replace("Mittagspause</div>", "Mittagspause</div>" + extra); pg = C.page(1080, 1080); C.load(pg, html, tmp_path / "a.html")
            assert bool(pg.evaluate(C.FIT)) is bad; pg.close()
    finally: C.close()
