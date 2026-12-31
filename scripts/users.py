"""Create the dashboard logins once (admin, approver, viewer) and close public sign-up. Passwords go to .env, never to the console."""
import re, secrets, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1])); sys.path.insert(0, str(Path(__file__).parent))
import httpx
from engine.common.config import ROOT, env
from migrate import ref
base, key = env("SUPABASE_URL"), env("SUPABASE_SECRET_KEY"); h = {"apikey": key, "Authorization": f"Bearer {key}"}
envf = ROOT / ".env"; text = envf.read_text(encoding="utf-8")
for role in ("admin", "approver", "reviewer", "viewer"):
    if re.search(rf"^{role.upper()}_LOGIN=\S", text, re.M): print(role, "exists"); continue
    mail, pw = f"{role}@growth-engine.example", secrets.token_urlsafe(14)
    r = httpx.post(f"{base}/auth/v1/admin/users", headers=h, json={"email": mail, "password": pw, "email_confirm": True}); r.raise_for_status()
    httpx.post(f"{base}/rest/v1/profiles", headers=h, json={"user_id": r.json()["id"], "role": role}).raise_for_status()
    text = text.rstrip("\n") + f"\n{role.upper()}_LOGIN={mail}\n{role.upper()}_PASSWORD={pw}\n"; envf.write_text(text, encoding="utf-8"); print(role, "created")
r = httpx.patch(f"https://api.supabase.com/v1/projects/{ref}/config/auth", headers={"Authorization": "Bearer " + env("SUPABASE_ACCESS_TOKEN")}, json={"disable_signup": True}); r.raise_for_status()
print("public sign-up off:", r.json().get("disable_signup"))
