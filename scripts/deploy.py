"""Deploy web/ to Vercel: creates the project once, syncs its settings from web/.env.local, builds in production. Usage: python scripts/deploy.py"""
import os, re, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))
import httpx
from engine.common.config import ROOT, env
NAME = "lunch-rechner-fallstudie"; token = env("VERCEL_TOKEN"); h = {"Authorization": f"Bearer {token}"}; api = "https://api.vercel.com"
r = httpx.get(f"{api}/v9/projects/{NAME}", headers=h)
if r.status_code == 404: r = httpx.post(f"{api}/v11/projects", headers=h, json={"name": NAME, "framework": "nextjs"}); print("project created")
r.raise_for_status(); p = r.json(); site = f"https://{NAME}.vercel.app"
local = dict(re.findall(r"^([A-Z_]+)=(.+)$", (ROOT / "web/.env.local").read_text(encoding="utf-8"), re.M)) | {"SITE_URL": site}
body = [{"key": k, "value": v, "type": "plain" if k.startswith("NEXT_PUBLIC") or k == "SITE_URL" else "encrypted", "target": ["production"]} for k, v in local.items()]
httpx.post(f"{api}/v10/projects/{p['id']}/env?upsert=true", headers=h, json=body).raise_for_status(); print("settings:", ", ".join(local))
run = subprocess.run("npx -y vercel@latest deploy --prod --yes", cwd=ROOT / "web", shell=True, text=True, encoding="utf-8", errors="replace", capture_output=True, env=os.environ | {"VERCEL_TOKEN": token, "VERCEL_ORG_ID": p["accountId"], "VERCEL_PROJECT_ID": p["id"]})
print((run.stdout + run.stderr).replace(token, "***")[-1500:])
if run.returncode: raise SystemExit(run.returncode)
print("domains:", [d["name"] for d in httpx.get(f"{api}/v9/projects/{p['id']}/domains", headers=h).json()["domains"]])
