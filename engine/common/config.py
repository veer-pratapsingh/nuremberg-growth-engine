from functools import lru_cache
from pathlib import Path
import os, re, yaml
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "outputs"
load_dotenv(ROOT / ".env")

@lru_cache
def cfg(name: str) -> dict:
    return yaml.safe_load((ROOT / "config" / f"{name}.yaml").read_text(encoding="utf-8"))

def merge(base, new):
    """The shape and keys of `base`, with every sensible number from `new`. Anything else in `new` is ignored."""
    if isinstance(base, dict): return {k: merge(v, new.get(str(k)) if isinstance(new, dict) else None) for k, v in base.items()}
    return new if isinstance(new, (int, float)) and not isinstance(new, bool) and abs(new) <= 1000 else base

def facts_text(lang="de", city: str | None = None) -> str:
    """`city`: the market the text is for. The brief opens Nuremberg; another city is played through as the next one."""
    f = cfg("facts"); t = "\n".join(f"- [{c['id']}] {c[lang]}" for c in f["company"]) + f"\n- [tax] {f['tax_2027'][f'statement_{lang}']}"
    return re.sub("Nürnberg|Nuremberg", lambda _: city, t) if city else t

def persona_for(role: str | None) -> str:
    """Map a job title to a persona key; the managing director is the fallback because every Impressum names one."""
    import re
    for key, p in cfg("personas").items():
        if role and re.search(p["titles"], role.lower()):
            return key
    return "ceo"

def env(name: str) -> str:
    v = os.getenv(name)
    if not v:
        raise SystemExit(f"{name} is empty in .env")
    return v
