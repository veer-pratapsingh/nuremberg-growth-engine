"""Rule checks shared by outreach and creatives: only known numbers, no invented proof."""
import re
from .config import cfg

def problems(text: str, extra_numbers=()) -> list[str]:
    f = cfg("facts"); out = []
    ok = {n.replace(".", ",") for n in [*f["allowed_numbers"], *map(str, extra_numbers)]}
    for n in re.findall(r"\d+(?:[.,]\d+)*", text):
        if n.replace(".", ",") not in ok: out.append(f"number {n} is not in the approved facts")
    for p in f["forbidden_patterns"]:
        if m := re.search(p, text, re.I): out.append(f"forbidden claim: '{m.group()}'")
    return out
