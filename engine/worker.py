"""Picks up requested runs, continues approved drafts, enriches new sign-ups. Runs on Render, or on a laptop."""
import os, threading, time, traceback, uuid
from .common.config import cfg
from .common.db import Jsonb, one, q
from .common.llm import AccountStop

ME, PLACE = uuid.uuid4().hex, "Render" if os.getenv("RENDER") else "a laptop"

def claim() -> bool:
    """One worker at a time: a second one waits until the first has been silent for a minute."""
    return bool(one("update worker set owner=%s, place=%s, beat=now() where owner=%s or beat < now() - interval '60 seconds' returning id", ME, PLACE, ME))

def heartbeat():
    last = time.monotonic()
    while True:
        time.sleep(15)
        try: mine = claim(); last = time.monotonic()
        except Exception: mine = time.monotonic() - last < 45        # a short network gap is fine; after a minute another worker may take over
        if not mine: print("another worker took over, stopping", flush=True); os._exit(1)

def share_config():
    """What the dashboard's forms offer."""
    a = cfg("angles"); choices = {"personas": {k: p["label"] for k, p in cfg("personas").items()}, "angles": [k for k in a if k not in ("reserve", "traps")], "formats": ["static", "carousel", "video", "postcard"]}
    for name, v in (("scoring", cfg("scoring")), ("choices", choices)): q("insert into settings (name, file_value) values (%s, %s) on conflict (name) do update set file_value=excluded.file_value", name, Jsonb(v))

def quick(release, every=4):
    """Approvals and rescoring take seconds, so they do not wait behind a long search."""
    from .__main__ import run
    from .graphs import outreach
    def step():
        if r := one("select id from runs where status='requested' and kind='rescore' order by id limit 1"): run(r["id"])
        if outreach.advance(release): print("drafts moved on", flush=True)
        outreach.recheck()
    while True: attempt(step); time.sleep(every)

def loop(every=4):
    from .__main__ import run, saver
    from .graphs import outreach
    if not claim():
        print("another worker is active, waiting for it to stop", flush=True)
        while not claim(): time.sleep(5)
    threading.Thread(target=heartbeat, daemon=True).start(); share_config()
    release = outreach.build_release(saver()); print("worker ready", flush=True)
    q("update runs set status='failed', finished_at=now(), errors=errors || %s where status='running' and kind <> 'leads'", Jsonb([{"error": "The worker restarted during this run. Start it again."}]))
    threading.Thread(target=quick, args=(release,), daemon=True).start()
    for r in q("select id from runs where status='running' and kind='leads'"): attempt(run, r["id"])      # interrupted by a restart
    while True:
        if r := one("select id from runs where status='requested' and kind <> 'rescore' order by id limit 1"): attempt(run, r["id"]); continue
        if q("select 1 from inbound where enriched_at is null and followup_status <> 'pending' limit 1") and not q("select 1 from runs where kind='inbound' and status='failed' and finished_at > now() - interval '10 minutes'"):
            q("insert into runs (kind) values ('inbound')"); continue
        time.sleep(every)

def attempt(f, *a):
    try: return f(*a)
    except AccountStop as e: print("model account stopped, everything else keeps running:", e, flush=True)
    except Exception: traceback.print_exc()
