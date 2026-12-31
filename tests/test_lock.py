"""The approval lock and access rules, on a real Postgres."""
import psycopg, pytest, pgserver
from engine.common.config import ROOT

@pytest.fixture(scope="module")
def uri(tmp_path_factory):
    s = pgserver.get_server(tmp_path_factory.mktemp("pg"), cleanup_mode="delete")
    with psycopg.connect(s.get_uri(), autocommit=True) as c:
        for f in ("db/local_shim.sql", "supabase/migrations/001_schema.sql", "supabase/migrations/003_functions.sql", "supabase/migrations/005_engine_role.sql", "supabase/migrations/006_online.sql", "supabase/migrations/008_learn.sql", "supabase/migrations/009_city_required.sql", "supabase/migrations/010_people_first.sql", "supabase/migrations/012_one_row.sql"): c.execute((ROOT / f).read_text(encoding="utf-8"))
    yield s.get_uri()
    s.cleanup()

@pytest.fixture
def db(uri):
    """Each test runs in a transaction that is rolled back."""
    with psycopg.connect(uri) as c:
        ids = {}
        for r in ("admin", "approver", "viewer", "stranger"):
            ids[r] = c.execute("insert into auth.users default values returning id").fetchone()[0]
            if r != "stranger": c.execute("insert into profiles values (%s,%s)", (ids[r], r))
        co = c.execute("insert into companies(domain,name,city) values('a.de','A','N') returning id").fetchone()[0]
        seq = lambda ch, step: c.execute("insert into sequences(company_id,step,day,channel,persona,body) values(%s,%s,0,%s,'hr','x') returning id", (co, step, ch)).fetchone()[0]
        class D: pass
        d = D(); d.c, d.co, d.letter, d.mail = c, co, seq("letter", 1), seq("email", 3)
        def who(role):
            c.execute("reset role"); c.execute("select set_config('request.jwt.claim.sub', %s, true)", (str(ids.get(role, "")),))
            if role != "engine": c.execute(f"set local role {'anon' if role == 'anon' else 'authenticated'}")
        d.who = who
        def fails(sql, *a, match=""):
            c.execute("savepoint s")
            with pytest.raises(psycopg.Error, match=match): c.execute(sql, a)
            c.execute("rollback to savepoint s")
        d.fails = fails
        d.status = lambda i: (c.execute("reset role"), c.execute("select status, approved_by from sequences where id=%s", (i,)).fetchone())[1]
        def approve(i): who("approver"); c.execute("update sequences set status='approved' where id=%s", (i,)); who("engine")
        d.approve, d.ids = approve, ids
        yield d
        c.rollback()

UP = "update sequences set status=%s where id=%s"

def test_approver_approves_and_is_recorded(db):
    db.approve(db.letter); assert db.status(db.letter) == ("approved", db.ids["approver"])
@pytest.mark.parametrize("role", ["viewer", "stranger"])
def test_others_cannot_approve(db, role):
    db.who(role); db.c.execute(UP, ("approved", db.letter)); assert db.status(db.letter)[0] == "draft"
def test_anon_sees_nothing(db):
    db.who("anon"); db.fails("select * from companies", match="permission denied"); db.fails("select * from inbound", match="permission denied")
def test_stranger_sees_nothing(db):
    db.who("stranger"); assert db.c.execute("select count(*) from companies").fetchone()[0] == 0
def test_viewer_reads(db):
    db.who("viewer"); assert db.c.execute("select count(*) from sequences").fetchone()[0] == 2
def test_viewer_cannot_promote_self(db):
    db.who("viewer"); db.c.execute("update profiles set role='admin' where user_id=%s", (db.ids["viewer"],))
    db.fails("insert into profiles values (%s,'admin')", db.ids["stranger"], match="row-level security")
    db.who("engine"); assert db.c.execute("select role from profiles where user_id=%s", (db.ids["viewer"],)).fetchone()[0] == "viewer"
def test_viewer_cannot_start_run(db):
    db.who("viewer"); db.fails("insert into runs(kind,params) values('leads',jsonb_build_object('city','N'))", match="row-level security")
def test_approver_starts_run_but_cannot_fake_status(db):
    db.who("approver"); db.c.execute("insert into runs(kind,params) values('leads',jsonb_build_object('city','N'))"); db.fails("insert into runs(kind,params,status) values('leads',jsonb_build_object('city','N'),'done')", match="permission denied")
def test_engine_cannot_approve(db):
    db.fails(UP, "approved", db.letter, match="signed-in person")
def test_engine_cannot_insert_approved(db):
    db.fails("insert into sequences(company_id,step,day,channel,persona,body,status) values(%s,9,0,'letter','hr','x','approved')", db.co, match="start as draft")
def test_unapproved_is_held(db):
    db.fails(UP, "outbox", db.letter, match="only approved")
def test_approved_letter_released(db):
    db.approve(db.letter); db.c.execute(UP, ("outbox", db.letter)); assert db.status(db.letter)[0] == "outbox"
def test_email_without_consent_blocked(db):
    db.approve(db.mail); db.fails(UP, "outbox", db.mail, match="no confirmed consent")
@pytest.mark.parametrize("confirmed,withdrawn,ok", [("now()", "null", True), ("null", "null", False), ("now()", "now()", False)])
def test_email_consent_states(db, confirmed, withdrawn, ok):
    db.c.execute(f"insert into consents(company_id,channel,text,version,source,confirmed_at,withdrawn_at) values(%s,'email','t','1','x',{confirmed},{withdrawn})", (db.co,))
    db.approve(db.mail)
    if ok: db.c.execute(UP, ("outbox", db.mail)); assert db.status(db.mail)[0] == "outbox"
    else: db.fails(UP, "outbox", db.mail, match="no confirmed consent")
def test_linkedin_note_needs_approval_only(db):
    i = db.c.execute("insert into sequences(company_id,step,day,channel,persona,body) values(%s,2,5,'linkedin_note','hr','x') returning id", (db.co,)).fetchone()[0]
    db.fails(UP, "outbox", i, match="only approved"); db.approve(i); db.c.execute(UP, ("outbox", i))
@pytest.mark.parametrize("col", ["subject", "body"])
def test_edit_after_approval_resets(db, col):
    db.approve(db.letter); db.c.execute(f"update sequences set {col}='changed' where id=%s", (db.letter,)); assert db.status(db.letter) == ("draft", None)
def test_edit_by_a_person_is_marked_and_never_empty(db):
    db.who("approver"); db.c.execute("update sequences set body='new' where id=%s", (db.letter,)); db.fails("update sequences set body=E' \n' where id=%s", db.letter, match="cannot be empty")
    db.who("engine"); assert db.c.execute("select edited_at is not null, check_result, body_en from sequences where id=%s", (db.letter,)).fetchone() == (True, "changed by hand", "")
def test_edit_and_release_in_one_statement(db):
    db.approve(db.letter); db.c.execute("update sequences set body='evil', status='outbox' where id=%s", (db.letter,)); assert db.status(db.letter)[0] == "draft"
def test_suppressed_company_blocked(db):
    db.approve(db.letter); db.c.execute("insert into suppression(company_id) values(%s)", (db.co,)); db.fails(UP, "outbox", db.letter, match="objected")
def test_approver_cannot_forge_approver_column(db):
    db.who("approver"); db.fails("update sequences set approved_by=null where id=%s", db.letter, match="permission denied")

def test_engine_login_works_but_cannot_decide(db):
    db.c.execute("set local role engine_worker")
    assert db.c.execute("update sequences set note='x', body='rewritten' where id=%s and edited_at is null", (db.letter,)).rowcount == 1
    assert db.c.execute("insert into runs (kind,params) values ('leads',jsonb_build_object('city','N'))").rowcount == 1
    db.fails(UP, "approved", db.letter); db.fails(UP, "outbox", db.letter, match="only approved")
    db.fails("insert into consents (channel,text,version,source) values ('email','x','1','x')"); db.fails("update consents set confirmed_at=now()")
    for t in ("profiles", "auth.users", "calls"): db.fails(f"select * from {t}", match="permission denied")
