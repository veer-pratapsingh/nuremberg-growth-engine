"""Runs on the laptop: picks up requested runs, continues approved drafts, enriches new sign-ups."""
import time, traceback
from .common.db import one, q
from .common.llm import AccountStop

def loop(every=4):
    from .__main__ import run, saver
    from .graphs import outreach
    release = outreach.build_release(saver()); print("worker ready", flush=True)
    for r in q("select id from runs where status='running' and kind='leads'"): attempt(run, r["id"])      # interrupted by a restart
    while True:
        if r := one("select id from runs where status='requested' order by id limit 1"): attempt(run, r["id"]); continue
        if attempt(outreach.advance, release): print("drafts moved on", flush=True)
        if q("select 1 from inbound where enriched_at is null and followup_status <> 'pending' limit 1") and not q("select 1 from runs where kind='inbound' and status='failed' and finished_at > now() - interval '10 minutes'"):
            q("insert into runs (kind) values ('inbound')"); continue
        time.sleep(every)

def attempt(f, *a):
    try: return f(*a)
    except AccountStop as e: print("model account stopped, everything else keeps running:", e, flush=True)
    except Exception: traceback.print_exc()
