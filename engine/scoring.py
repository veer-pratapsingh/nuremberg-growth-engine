"""Score = 60 fit + 40 signals. Pure functions, all weights in config/scoring.yaml."""
import re
from collections import defaultdict
from datetime import date
from .common.config import cfg

LABEL = {"headcount": "on-site headcount {headcount_band}", "canteen": "canteen: {canteen}", "industry": "{industry_fit} industry ({industry})",
         "onsite_share": "on-site work: {onsite_share}", "decision_maker": "named contact: {contact_role}"}

def score(c: dict, signals: list[dict], today: date | None = None) -> tuple[float, dict, str]:
    s, today = cfg("scoring"), today or date.today(); f = s["fit"]
    role = "unknown"
    if c.get("contact_name"):
        from .common.config import persona_for
        role = "recruiter" if re.search(r"recruit|talent acquisition", c.get("contact_role") or "", re.I) else "people_or_office" if persona_for(c.get("contact_role")) in ("hr", "office_manager", "facility_manager") else "managing_director"
    canteen = c.get("canteen") or "unknown"
    if canteen == "unknown" and c.get("headcount_band") == "over_1000": canteen = "unknown_over_1000"   # a site this big usually has one
    b = {"headcount": f["headcount"].get(c.get("headcount_band") or "unknown", 0), "canteen": f["canteen"][canteen],
         "industry": f["industry"].get(c.get("industry_fit"), 0), "onsite_share": f["onsite_share"][c.get("onsite_share") or "unknown"],
         "decision_maker": f["decision_maker"][role]}
    why = {k: LABEL[k].format_map(defaultdict(lambda: "?", {n: v for n, v in c.items() if v})) for k in b}
    for sig in signals:
        w = s["signals"][sig["type"]]
        pts = max([v for n, v in w.items() if int(sig.get("n") or 0) >= int(n)], default=0) if isinstance(w, dict) else w
        d = sig.get("seen_on"); d = date.fromisoformat(d[:10]) if isinstance(d, str) else d
        if d and (today - d).days > s["stale_after_days"]: pts /= 2
        if pts > b.get(sig["type"], 0): b[sig["type"]] = pts; why[sig["type"]] = sig["detail"]
    top = sorted(b, key=b.get, reverse=True)[:3]
    return sum(b.values()), b, " · ".join(f"{why[k]} (+{b[k]:g})" for k in top if b[k])

def fits(c: dict) -> bool:
    """Ideal customer: right industry, 50+ people on site as far as known."""
    return c.get("industry_fit") in ("target", "adjacent") and c.get("headcount_band") not in ("under_50",)
