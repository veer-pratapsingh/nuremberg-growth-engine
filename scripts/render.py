"""Run the worker on Render: creates the service once, syncs its settings from .env, deploys the pushed main branch and waits. Usage: python scripts/render.py"""
import os, subprocess, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))
import httpx
from engine.common.config import ROOT, env
NAME, KEYS = "growth-engine-worker", ["LLM_MODEL", "SUPABASE_URL", "SUPABASE_SECRET_KEY", "SUPABASE_DB_URL", "CALCULATOR_URL"]
KEYS += [k for k in ("LLM_WRITER", "CLAUDE_LIMIT_USD") if os.getenv(k)]; models = env("LLM_MODEL") + (os.getenv("LLM_WRITER") or "")
KEYS += ["ANTHROPIC_API_KEY"] * ("claude" in models) + ["OPENAI_API_KEY"] * ("gpt" in models)
api = httpx.Client(base_url="https://api.render.com/v1", headers={"Authorization": "Bearer " + env("RENDER_API_KEY").strip()}, timeout=60)
def call(method, path, **k):
    r = api.request(method, path, **k)
    if r.status_code >= 300: raise SystemExit(f"Render answered {r.status_code}: {r.text[:500]}")
    return r.json()
def service():
    return next((x["service"] for x in call("GET", "/services", params={"name": NAME, "limit": 20}) if x["service"]["name"] == NAME), None)

if __name__ == "__main__":
    settings = [{"key": k, "value": env(k)} for k in KEYS]; s = service()
    if s:
        call("PUT", f"/services/{s['id']}/env-vars", json=settings); dep = call("POST", f"/services/{s['id']}/deploys", json={})["id"]
    else:
        repo = subprocess.run(["git", "remote", "get-url", "origin"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip().removesuffix(".git")
        new = call("POST", "/services", json={"type": "background_worker", "name": NAME, "ownerId": call("GET", "/owners")[0]["owner"]["id"], "repo": repo, "branch": "main", "autoDeployTrigger": "off", "envVars": settings,
            "serviceDetails": {"runtime": "docker", "plan": "1c-2g", "region": "frankfurt", "numInstances": 1, "envSpecificDetails": {"dockerfilePath": "./Dockerfile"}}})
        s, dep = new["service"], new["deployId"]
    print(s["id"], s["serviceDetails"]["plan"], s["serviceDetails"]["region"], "settings:", ", ".join(KEYS), flush=True)
    while (st := call("GET", f"/services/{s['id']}/deploys/{dep}")["status"]) not in ("live", "build_failed", "update_failed", "pre_deploy_failed", "canceled", "deactivated"): time.sleep(10)
    print("deploy", st); sys.exit(st != "live")
