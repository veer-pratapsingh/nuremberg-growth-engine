"""python -m engine leads --city Regensburg --limit 20   |   rescore --city X   |   export --city X   |   worker"""
import argparse, csv, re, sys, time
from .common import llm
from .common.config import OUT, cfg, merge
from .common.db import Jsonb, one, pool, q, url

def saver():
    from langgraph.checkpoint.postgres import PostgresSaver
    from psycopg.rows import dict_row
    from psycopg_pool import ConnectionPool
    def conf(c): c.execute("set search_path to engine")     # private schema, not exposed through the API
    p = ConnectionPool(url(), min_size=1, max_size=4, open=True, configure=conf, kwargs={"autocommit": True, "prepare_threshold": None, "row_factory": dict_row})
    s = PostgresSaver(p); s.setup(); return s

def weights():
    """Weights changed in the dashboard win over config/scoring.yaml."""
    cfg.cache_clear(); s = cfg("scoring"); s.update(merge(s, (one("select value from settings where name='scoring'") or {}).get("value")))

def run(run_id: int):
    """Execute one row of the runs table and write the result back."""
    r = one("update runs set status='running', started_at=coalesce(started_at, now()) where id=%s returning *", run_id); p = r["params"]; before, over = llm.spend["usd"], llm.spend["over_limit"]
    try:
        weights()
        if r["kind"] == "leads":
            from .graphs import leads
            m = cfg("market"); g = leads.build(saver()); c = {"configurable": {"thread_id": f"run-{run_id}"}, "max_concurrency": 8}
            fresh = {"run_id": run_id, "city": p.get("city") or m["city"], "radius_km": int(m["radius_km"] if p.get("radius_km") is None else p["radius_km"]), "limit": int(p.get("limit") or m["limit"]), "companies": {}, "errors": [], "counts": {}}
            s0 = leads.web.searches
            out = g.invoke(None if g.get_state(c).values else fresh, c)            # a crashed run continues where it stopped
            counts, errors, n = out["counts"], out["errors"], leads.web.searches - s0; export(fresh["city"])
            if time.time() < leads.web.paused_until: counts["web_search"] = "refused for now, so this run relied more on the job board"
        elif r["kind"] == "rescore":
            from .graphs import leads
            city = p.get("city") or cfg("market")["city"]; counts, errors, n = {"rescored": leads.rescore(city)}, [], 0; export(city)
        else:
            import importlib
            counts, errors = importlib.import_module(f".graphs.{r['kind']}", __package__).main(run_id, p); n = 0
        if llm.spend["over_limit"] > over: counts["writer"] = f"Claude's limit of ${llm.LIMIT:g} a month is used up, so {llm.MODEL} wrote"
        q("update runs set status='done', finished_at=now(), counts=%s, errors=%s, searches_used=%s, llm_usd=llm_usd+%s, progress='finished' where id=%s", Jsonb(counts), Jsonb(errors), n, llm.spend["usd"] - before, run_id)
        print("done", counts, f"{len(errors)} errors, ${llm.spend['usd'] - before:.2f}")
    except BaseException as e:
        q("update runs set status='failed', finished_at=now(), errors=errors || %s, llm_usd=llm_usd+%s where id=%s", Jsonb([{"error": repr(e)[:500]}]), llm.spend["usd"] - before, run_id); raise

def export(city: str):
    rows = q("""select c.rank, c.name, c.score, c.website, c.address, c.industry, c.headcount_band, c.headcount_note, c.canteen, c.onsite_share, c.contact_name, c.contact_role, c.contact_source, c.local_jobs, c.why,
        (select string_agg(s.type || ': ' || s.detail || coalesce(' (' || s.seen_on || ')', ''), ' | ' order by s.id) from signals s where s.company_id=c.id) signals,
        (select string_agg(s.url, ' | ' order by s.id) from signals s where s.company_id=c.id) signal_sources,
        c.evidence->'headcount'->>'quote' headcount_evidence, c.evidence->'canteen'->>'quote' canteen_evidence, c.breakdown::text score_breakdown
        from companies c where city=%s order by rank""", city)
    if not rows: return
    OUT.mkdir(exist_ok=True); f = OUT / f"companies_{re.sub(r"[^\w .()-]", "", city)}.csv"
    with f.open("w", newline="", encoding="utf-8-sig") as h:
        w = csv.DictWriter(h, rows[0].keys()); w.writeheader(); w.writerows(rows)
    print(f"{len(rows)} rows -> {f}")

if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    a = argparse.ArgumentParser(prog="engine"); a.add_argument("cmd"); a.add_argument("--city"); a.add_argument("--radius", type=int); a.add_argument("--limit", type=int); a.add_argument("--run", type=int)
    a.add_argument("--only", help="creatives: one angle"); a.add_argument("--learn", action="store_true", help="creatives: read results, plan the next batch")
    for x in ("persona", "angle", "hook", "format"): a.add_argument(f"--{x}", help="creatives: one brief typed by hand")
    x = a.parse_args(); pool()
    if x.cmd == "worker":
        from .worker import loop; loop()
    elif x.cmd == "export": export(x.city or cfg("market")["city"])
    elif x.cmd == "resume": run(x.run)
    else:
        brief = {k: getattr(x, k) for k in ("persona", "angle", "hook", "format")} if x.hook else None
        params = {k: v for k, v in {"city": x.city, "radius_km": x.radius, "limit": x.limit, "only": x.only, "learn": x.learn, "brief": brief}.items() if v}
        run(one("insert into runs (kind, params) values (%s, %s) returning id", x.cmd, Jsonb(params))["id"])
