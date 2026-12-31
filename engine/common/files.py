"""Puts finished files where the dashboard can show them."""
import mimetypes, os
from pathlib import Path
import httpx

def upload(f: Path, bucket="creatives", name="") -> str | None:
    """Public address for creatives. Files in the private bucket open only through a signed link."""
    base, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SECRET_KEY")
    if os.getenv("LOCAL_DB") == "1" or not (base and key): return None
    h = {"apikey": key, "Authorization": f"Bearer {key}", "x-upsert": "true", "content-type": mimetypes.guess_type(f.name)[0] or "application/octet-stream"}
    httpx.post(f"{base}/storage/v1/object/{bucket}/{name or f.name}", headers=h, content=f.read_bytes(), timeout=120).raise_for_status()
    return f"{base}/storage/v1/object/public/{bucket}/{name or f.name}"
