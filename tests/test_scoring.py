from datetime import date
from engine.common.config import persona_for
from engine.common.jobboard import core
from engine.graphs.leads import names_match, digest
from engine.scoring import fits, score
C = dict(headcount_band="250-1000", canteen="no", industry_fit="target", industry="software", onsite_share="office", contact_name="A B", contact_role="HR Managerin")
S = [dict(type="hiring_office_hr", detail="h", seen_on="2026-12-20"), dict(type="hiring_volume", n=12, detail="v", seen_on="2026-12-20"), dict(type="office_move", detail="m", seen_on="2026-12-01"), dict(type="benefits_or_rto", detail="b", seen_on=None)]
T = date(2026, 12, 31)
def test_perfect_company_scores_100(): assert score(C, S, T)[0] == 100
def test_unknowns_and_canteen(): assert score({}, [], T)[0] == 6 + 8 + 3 and score({**C, "canteen": "yes"}, [], T)[0] == 30
def test_old_signal_counts_half(): assert score(C, [{**S[2], "seen_on": "2026-08-01"}], T)[1]["office_move"] == 5
def test_why_uses_three_largest(): assert score(C, S, T)[2].count("(+") == 3
def test_fits(): assert fits(C) and not fits({**C, "headcount_band": "under_50"}) and not fits({**C, "industry_fit": "excluded"})
def test_persona(): assert [persona_for(r) for r in ("Leiterin Personal", "Geschäftsführer", "Office Managerin", "Leiter Einkauf", None, "Chief People Officer", "Chief Resources Officer (CRO)", "Chief Financial Officer", "Chief Executive Officer", "Head of Office")] == ["hr", "ceo", "office_manager", "procurement", "ceo", "hr", "hr", "cfo", "ceo", "office_manager"]
def test_a_label_needs_words_that_carry_it():
    from engine.graphs.leads import benefit_label as b, short_role
    assert b("office_presence", "Zwei bis drei Tage pro Woche mobil zu arbeiten") is b("office_presence", "Hybrides Arbeiten, flexible Zeiten") is b("office_presence", "Mobiles Arbeiten") is b("meal_benefit", "Hauseigene Kantine mit Essenszuschuss") is None
    assert b("office_presence", "Drei Tage vor Ort im Team") == "stresses office presence" and b("office_presence", "Helle, moderne Büroräume") == "presents its offices as a benefit" and b("meal_benefit", "kostenfreies Mittagessen am Mittwoch") == b("meal_benefit", "Casino, Essensgutscheine") == "offers a meal benefit"
    assert b("other_benefits", "Viele Benefits, Kantine, flexible Zeiten") == "advertises employee benefits"
    assert short_role("Chief People Officer (group-wide; no contact in X)") == "Chief People Officer, group-wide" and short_role("Geschäftsführer (Vorsitz)") == "Geschäftsführer (Vorsitz)"
def test_recruiter_is_not_a_decision_maker(): assert score({**C, "contact_role": "Recruiting contact (job ad)"}, S, T)[1]["decision_maker"] == 2
def test_core_name(): assert core("Müller Medien GmbH & Co. KG") == "müller medien"
def test_domains(): assert names_match("müller medien", "mueller-medien.de") and names_match("rödl", "roedl.com") and not names_match("müller medien", "helixjobs.com")
def test_digest_keeps_evidence(): assert "keine Kantine" in digest("a\n" * 5000 + "Wir haben keine Kantine.\n" + "b\n" * 3000)

def test_job_titles_that_count_as_office_or_hr_hiring():
    import re; from engine.common.config import cfg
    s = cfg("search")["job_board"]; hit = lambda t: bool(re.search(s["signal_title_pattern"], t, re.I)) and not re.search(s["signal_title_exclude"], t, re.I)
    assert all(map(hit, ["Office Manager (m/w/d)", "HR Business Partner (w/m/d)", "Senior Recruiter (d/m/w)", "Teamassistenz (m/w/d) in Teilzeit"]))
    assert not any(map(hit, ["IT Service Manager End User Workplace & Client Management", "Dig. Business Solution Profess. - PMO HR Document Mgmt.", "Fachkraft Lagerlogistik – Teamassistenz", "Student Job: Rezeption A&O Hostels"]))

def test_unknown_canteen_earns_nothing_at_a_very_large_site():
    pts = lambda band: score({"headcount_band": band}, [])[1]["canteen"]
    assert pts("250-1000") == 8 and pts("over_1000") == 0

def test_local_address_ignores_the_head_office():
    from engine.common.jobboard import local_address
    p = lambda s, z, o, la, lo: {"adresse": {"strasse": s, "plz": z, "ort": o}, "breite": la, "laenge": lo}
    nbg = p("Beuthener Straße 41", "90471", "Nürnberg, Mittelfranken", 49.42, 11.13); bare = p(None, "90471", "Nürnberg", 49.42, 11.12); hq = p("Schickardstr. 7", "72124", "Pliezhausen", 48.56, 9.2)
    assert local_address([hq, hq, bare, bare, nbg], (49.45, 11.08), 25) == "Beuthener Straße 41, 90471 Nürnberg" and local_address([bare], (49.45, 11.08), 25) == "90471 Nürnberg" and local_address([hq], (49.45, 11.08), 25) is None

def test_site_address_prefers_the_local_website_address():
    from engine.graphs.leads import site_address as s
    assert s("Schnorrstraße 5a | 90471 Nürnberg", "90443 Nürnberg", ["90", "91"]) == "Schnorrstraße 5a, 90471 Nürnberg" and s("Augustenstrasse 44\n70178 Stuttgart", None, ["90"]) is None and s("X 1, 72124 Pliezhausen", "B 41, 90471 Nürnberg", ["90"]) == "B 41, 90471 Nürnberg"

def test_one_company_with_two_domains_is_saved_once():
    from engine.common.db import q; from engine.graphs import leads
    c = {**C, "name": "Zwilling Test GmbH", "evidence": {}, "signals": [], "local_jobs": 0, "industry_fit": "target"}
    try:
        leads.save({"city": "Doppelstadt", "run_id": None, "companies": {"zwilling-a.test": {**c, "address": None}, "zwilling-b.test": {**c, "address": "Weg 1, 90402 N"}}})
        assert [r["domain"] for r in q("select domain from companies where city='Doppelstadt'")] == ["zwilling-b.test"]
    finally: q("delete from companies where city='Doppelstadt'")

def test_unknown_city_stops_before_searching(monkeypatch):
    import pytest; from engine.graphs import leads
    monkeypatch.setattr(leads.jobboard, "employers", lambda *a: {}); monkeypatch.setattr(leads, "in_the_news", lambda c: 1 / 0)
    with pytest.raises(RuntimeError, match="spelling"): leads.discover({"city": "Quatsch", "radius_km": 0, "limit": 5})

def test_discover_passes_the_local_address_on(monkeypatch):
    from engine.graphs import leads
    firm = {"name": "Muster GmbH", "jobs": [{"title": "Office Manager", "signal": True}], "address": "Weg 1, 90402 Nürnberg", "area": ["90"]}
    monkeypatch.setattr(leads.jobboard, "employers", lambda *a: {"muster": firm}); monkeypatch.setattr(leads, "in_the_news", lambda c: [{"company": "Neu AG", "url": "http://n"}])
    news, board = leads.discover({"city": "Nürnberg", "radius_km": 25, "limit": 5})["candidates"]
    assert board["address"] == firm["address"] and news["area"] == board["area"] == ["90"]

def test_own_news_belongs_to_its_publisher():
    from engine.graphs.leads import owner
    assert owner("https://blog.metz-ce.de/x", {"metz.de": {}, "metz-ce.de": {}}) == "metz-ce.de" and owner("https://www.bild.de/x", {"metz.de": {}}) is None
