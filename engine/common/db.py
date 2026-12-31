"""Postgres access for the engine (Supabase session pooler, or the local test database)."""
import os
from pathlib import Path
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool
from .config import ROOT, env

_pool = None

def url() -> str:
    if u := os.getenv("SUPABASE_DB_URL"):
        return u
    if os.getenv("LOCAL_DB") == "1":         # embedded Postgres 16 for tests and offline work
        import pgserver, psycopg
        u = pgserver.get_server(Path.home() / os.getenv("LOCAL_DB_NAME", ".bellabona-pg"), cleanup_mode=None).get_uri()
        with psycopg.connect(u, autocommit=True) as c:
            if not c.execute("select 1 from pg_roles where rolname='anon'").fetchone():
                for f in ("db/local_shim.sql", "supabase/migrations/001_schema.sql", "supabase/migrations/003_functions.sql", "supabase/migrations/004_company_per_city.sql", "supabase/migrations/005_engine_role.sql", "supabase/migrations/006_online.sql", "supabase/migrations/008_learn.sql", "supabase/migrations/009_city_required.sql", "supabase/migrations/010_people_first.sql", "supabase/migrations/011_checked.sql", "supabase/migrations/012_one_row.sql", "supabase/migrations/013_claude_limit.sql"):
                    c.execute((ROOT / f).read_text(encoding="utf-8"))
        return u
    return env("SUPABASE_DB_URL")

def pool() -> ConnectionPool:
    global _pool
    if _pool is None:
        _pool = ConnectionPool(url(), min_size=1, max_size=5, open=True,
                               kwargs={"row_factory": dict_row, "autocommit": True, "prepare_threshold": None})
    return _pool

def q(sql: str, *args) -> list[dict]:
    with pool().connection() as c:
        cur = c.execute(sql, args or None)
        return cur.fetchall() if cur.description else []

def one(sql: str, *args) -> dict | None:
    rows = q(sql, *args)
    return rows[0] if rows else None

__all__ = ["q", "one", "pool", "url", "Jsonb"]
