"""End-to-end check of the deployed site with Resend's own test inbox. Removes what it created. Usage: python scripts/check_live.py"""
import sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))
import httpx
from engine.common.config import env
U = env("CALCULATOR_URL").rstrip("/"); b, k = env("SUPABASE_URL") + "/rest/v1", env("SUPABASE_SECRET_KEY"); h = {"apikey": k, "Authorization": f"Bearer {k}", "Prefer": "return=representation"}; bad = 0; ME = f"delivered+{int(time.time())}@resend.dev"      # a new label each time: one address may sign up three times a day
def ok(name, cond, info=""):
    global bad; bad += not cond; print("ok  " if cond else "FAIL", name, info)
c = httpx.Client(timeout=30); inputs = {"headcount": 120, "days": 12, "share": .6, "price": 9.2, "subsidy": 5.1}
lead = lambda **x: c.post(U + "/api/lead", json={"name": "Live Test", "company": "Live-Check", "email": ME, "inputs": inputs, "consents": {"email": True}} | x)
row = lambda: httpx.get(b + "/inbound?company=eq.Live-Check&select=*,consents(*),pipeline(*)", headers=h).json()
try:
    for p in ("/", "/ops", "/datenschutz", "/bestaetigen", "/memo?headcount=120&days=12&share=0.6&price=9.2&subsidy=5.1"): r = c.get(U + p); ok(f"GET {p.split('?')[0]}", r.status_code == 200 and "noindex" in r.text)
    ok("bad email refused", lead(email="x@y").status_code == 400); ok("bot field stores nothing", lead(website="x").json() == {"ok": True, "mail": False} and not row())
    r = lead(); ok("sign-up saved, mail sent", r.json() == {"ok": True, "mail": True}, r.text[:120]); d = row()[0]
    ok("result computed on the server", d["result"]["total"] == 4536, d["result"]); ok("sales task exists", d["pipeline"] and "24 hours" in str(d["pipeline"])); ok("consent waits for confirmation", d["consents"][0]["confirmed_at"] is None)
    t = d["consents"][0]["token"].split("-")[0]; c.get(f"{U}/bestaetigen?t={t}"); ok("opening the link alone does not confirm", row()[0]["consents"][0]["confirmed_at"] is None)
    c.post(U + "/api/optin", json={"t": t, "off": False}); ok("button confirms", row()[0]["consents"][0]["confirmed_at"] is not None); c.post(U + "/api/optin", json={"t": t, "off": True}); ok("withdrawal works", row()[0]["consents"][0]["withdrawn_at"] is not None)
    for p in ("start", "book", "finish"): ok(f"voice/{p} closed to strangers", c.post(f"{U}/api/voice/{p}", json={}).status_code == 403)
    pub = {"apikey": env("SUPABASE_PUBLISHABLE_KEY")}; ok("public key reads no leads", httpx.get(b + "/inbound?select=*", headers=pub).status_code in (401, 403))
finally:
    for x in row(): httpx.delete(f"{b}/inbound?id=eq.{x['id']}", headers=h)
    httpx.delete(f"{b}/suppression?email=eq.{ME.replace('+', '%2B')}", headers=h)
print("all good" if not bad else f"{bad} failed"); sys.exit(bool(bad))
