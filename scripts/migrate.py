"""Apply supabase/migrations/*.sql once each, through the Supabase management API. Usage: python scripts/migrate.py"""
import re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))
import httpx
from engine.common.config import ROOT, env
ref = re.search(r"https://([a-z0-9]+)\.supabase", env("SUPABASE_URL")).group(1)
def sql(q):
    r = httpx.post(f"https://api.supabase.com/v1/projects/{ref}/database/query", headers={"Authorization": "Bearer " + env("SUPABASE_ACCESS_TOKEN")}, json={"query": q}, timeout=60)
    if r.status_code >= 300: raise SystemExit(f"HTTP {r.status_code}: {r.text[:600]}")
    return r.json()
if __name__ == "__main__":
    sql("create schema if not exists engine; create table if not exists engine.migrations (name text primary key, at timestamptz default now())")
    done = {r["name"] for r in sql("select name from engine.migrations")}
    for f in sorted((ROOT / "supabase/migrations").glob("*.sql")):
        if f.name in done: print("already applied", f.name); continue
        sql("begin;\n" + f.read_text(encoding="utf-8") + f"\ninsert into engine.migrations(name) values('{f.name}');\ncommit;"); print("applied", f.name)
