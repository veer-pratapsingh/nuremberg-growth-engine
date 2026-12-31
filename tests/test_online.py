"""What a reviewer may do from the website, editable weights, one worker at a time."""
import pytest
from psycopg.types.json import Jsonb
from engine.common.config import cfg, merge
from test_lock import db, uri  # noqa: F401  same database and people

@pytest.fixture
def reviewer(db):
    db.c.execute("reset role"); i = db.c.execute("insert into auth.users default values returning id").fetchone()[0]
    db.c.execute("insert into profiles values (%s,'reviewer')", (i,)); db.ids["reviewer"] = i; db.who("reviewer"); return db

def start(d, kind, p): return d.c.execute("insert into runs(kind,params) values(%s,%s) returning params", (kind, Jsonb(p))).fetchone()[0]

def test_reviewer_runs_are_small_and_cleaned(reviewer):
    assert start(reviewer, "leads", {"city": "Bamberg", "limit": 500, "radius_km": 900, "extra": "x"}) == {"city": "Bamberg", "limit": 20, "radius_km": 50}
    assert start(reviewer, "leads", {"city": "Bamberg"})["limit"] == 10
    assert start(reviewer, "outreach", {"city": "Nürnberg", "company_ids": [1, 2]}) == {"city": "Nürnberg", "limit": 10}
def test_reviewer_cannot_replace_the_batch(reviewer):
    for p in ({}, {"only": "rut"}): reviewer.fails("insert into runs(kind,params) values('creatives',%s)", Jsonb(p), match="one creative at a time")
    b = {"persona": "hr", "angle": "rut", "hook": "Hallo", "format": "static"}; assert start(reviewer, "creatives", {"brief": b, "only": "rut"}) == {"brief": b}; assert start(reviewer, "creatives", {"learn": True, "only": "rut"}) == {"learn": True}
    reviewer.fails("insert into runs(kind) values('inbound')", match="cannot start")
def test_daily_limit_counts_rescores_apart(reviewer):
    for _ in range(10): start(reviewer, "leads", {"city": "Bamberg"})
    reviewer.fails("insert into runs(kind,params) values('outreach',%s)", Jsonb({"city": "Bamberg"}), match="Daily limit"); start(reviewer, "rescore", {"city": "Nürnberg"})
def test_approver_and_engine_keep_large_runs(db):
    db.who("approver"); assert start(db, "leads", {"city": "Nürnberg", "limit": 150})["limit"] == 150; assert start(db, "creatives", {}) == {}
@pytest.mark.parametrize("p", [{}, {"city": ""}, {"city": "   "}])
def test_blank_city_never_means_the_home_city(db, p):
    db.who("approver")
    for k in ("leads", "outreach", "rescore"): db.fails("insert into runs(kind,params) values(%s,%s)", k, Jsonb(p), match="Enter a city")
@pytest.mark.parametrize("city", ["../../etc", "a\\b", "x" * 61])
def test_city_cannot_become_a_path(db, city):
    db.who("approver"); db.fails("insert into runs(kind,params) values('leads',%s)", Jsonb({"city": city}), match="not a city")
def test_reviewer_approves_and_tunes_only_scoring(reviewer):
    c = reviewer.c; c.execute("update sequences set status='approved' where id=%s", (reviewer.letter,)); assert reviewer.status(reviewer.letter) == ("approved", reviewer.ids["reviewer"])
    c.execute("insert into settings(name,file_value) values('scoring','{}'),('choices','{}')"); reviewer.who("reviewer")
    assert [c.execute("update settings set value='{\"a\":1}' where name=%s", (n,)).rowcount for n in ("scoring", "choices")] == [1, 0]
    reviewer.fails("update settings set file_value='{}'", match="permission denied"); reviewer.fails("update worker set owner='x'", match="permission denied")
    reviewer.who("viewer"); assert c.execute("update settings set value='{}'").rowcount == 0
def test_reviewer_may_describe_a_new_reader(reviewer):
    c = reviewer.c; ask = lambda p: c.execute("insert into runs(kind,params) values('outreach',%s) returning params", (Jsonb({"city": "N", "limit": 99, "persona": p}),)).fetchone()[0]
    assert ask({"label": "x" * 99, "cares": "c", "evil": 1}) == {"city": "N", "limit": 10, "persona": {"label": "x" * 40, "cares": "c"}} and ask("cfo")["persona"] == "cfo" and ask(None) == {"city": "N", "limit": 10}
def test_nobody_reads_the_confirmation_code(reviewer):
    reviewer.c.execute("select channel, confirmed_at from consents"); reviewer.fails("select token from consents", match="permission denied")
def test_five_calls_a_day(reviewer):
    reviewer.fails("select start_call(%s)", reviewer.ids["reviewer"], match="permission denied"); reviewer.who("engine")
    ask = lambda who: reviewer.c.execute("select start_call(%s)", (reviewer.ids[who],)).fetchone()[0]
    assert [ask("reviewer") for _ in range(6)] == [True] * 5 + [False] and all(ask("approver") for _ in range(6))

def test_bad_weights_are_ignored():
    s = cfg("scoring"); new = merge(s, {"fit": {"headcount": {"50-99": 9}, "canteen": {"yes": "lots"}, "new": 5}, "signals": {"hiring_volume": {"3": 7}, "office_move": True}, "stale_after_days": float("nan")})
    assert new["fit"]["headcount"]["50-99"] == 9 and new["signals"]["hiring_volume"][3] == 7
    assert new["fit"]["canteen"] == s["fit"]["canteen"] and new["signals"]["office_move"] == 10 and new["stale_after_days"] == 90 and "new" not in new["fit"]
    assert merge(s, None) == s and merge(s, [1]) == s

def test_second_worker_waits(monkeypatch):
    from engine import worker as w
    from engine.common.db import q
    q("update worker set owner='', beat='epoch'"); assert w.claim() and w.claim(); mine = w.ME
    monkeypatch.setattr(w, "ME", "other"); assert not w.claim(); q("update worker set beat=now() - interval '61 seconds'"); assert w.claim()
    monkeypatch.setattr(w, "ME", mine); assert not w.claim(); q("update worker set owner='', beat='epoch'")

def test_approvals_do_not_wait_for_a_long_run(monkeypatch):
    import threading, time
    from engine import __main__ as m, worker as w
    from engine.common.db import q
    from engine.graphs import outreach
    seen, long_run_over = [], threading.Event(); q("update worker set owner='', beat='epoch'"); q("update runs set status='done' where status in ('requested','running')")
    monkeypatch.setattr(m, "saver", lambda: None); monkeypatch.setattr(outreach, "build_release", lambda s: None); monkeypatch.setattr(outreach, "advance", lambda g: seen.append("approvals"))
    def run(i):
        k = q("update runs set status='running' where id=%s returning kind", i)[0]["kind"]
        if k == "leads": long_run_over.wait(10)
        q("update runs set status='done' where id=%s", i); seen.append(k)
    monkeypatch.setattr(m, "run", run); q("insert into runs (kind) values ('leads')"); q("insert into runs (kind) values ('rescore')")
    monkeypatch.setattr(w, "heartbeat", lambda: None); before = set(threading.enumerate()); threading.Thread(target=w.loop, args=(.1,), daemon=True).start()
    end = time.time() + 8
    while time.time() < end and "rescore" not in seen: time.sleep(.05)
    assert "rescore" in seen and "leads" not in seen; long_run_over.set()
    while time.time() < end and "leads" not in seen: time.sleep(.05)
    def stop(*a): raise SystemExit
    monkeypatch.setattr(w, "one", stop); [t.join(6) for t in set(threading.enumerate()) - before if t.daemon and t.name.endswith(("(loop)", "(quick)"))]
    assert "leads" in seen and not [t for t in threading.enumerate() if t.name.endswith(("(loop)", "(quick)"))]; q("update worker set owner='', beat='epoch'")
