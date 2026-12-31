"""Give the engine_worker role a fresh password and save its session-pooler address in .env. Usage: python scripts/engine_login.py"""
import re, secrets
import httpx
from migrate import ref, sql
from engine.common.config import ROOT, env

if __name__ == "__main__":
    r = httpx.get(f"https://api.supabase.com/v1/projects/{ref}/config/database/pooler", headers={"Authorization": "Bearer " + env("SUPABASE_ACCESS_TOKEN")}, timeout=30); r.raise_for_status()
    host = next(p["db_host"] for p in r.json() if p["database_type"] == "PRIMARY")
    pw = secrets.token_hex(24)                              # hex only: safe inside SQL and inside the address
    sql(f"alter role engine_worker login password '{pw}'")
    f = ROOT / ".env"; line = f"SUPABASE_DB_URL=postgresql://engine_worker.{ref}:{pw}@{host}:5432/postgres?sslmode=require"
    text, n = re.subn(r"(?m)^SUPABASE_DB_URL=.*$", line, f.read_text(encoding="utf-8"))
    f.write_text(text if n else text.rstrip() + "\n" + line + "\n", encoding="utf-8"); print("saved the login for engine_worker in .env, host", host)
