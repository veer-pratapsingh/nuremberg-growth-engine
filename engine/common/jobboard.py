"""Federal job board (unofficial API: search is v6, ad details are v4)."""
import base64, math, re
from collections import Counter
from statistics import median
from concurrent.futures import ThreadPoolExecutor
import httpx
from .config import cfg

BASE = "https://rest.arbeitsagentur.de/jobboerse/jobsuche-service/pc"
http = httpx.Client(headers={"X-API-Key": "jobboerse-jobsuche"}, timeout=40)
LEGAL = r"\b(gmbh|ag|se|kg|kgaa|co|mbh|ohg|e ?k|e ?v|eg|inc|ltd|ug|holding|gruppe|group|deutschland|germany|niederlassung|zweigniederlassung|standort|nürnberg|erlangen|fürth|und|the)\b"

def core(name: str) -> str:
    """'Müller Medien GmbH & Co. KG' -> 'müller medien'"""
    n = re.sub(r"[^\w\s-]", " ", re.sub(r"\(.*?\)", " ", name.lower()))
    c = re.sub(r"\s+", " ", re.sub(LEGAL, " ", n)).strip(" -")
    return c or n.strip()

def search(city: str, radius: int, page=1, was=None) -> list[dict]:
    p = {"wo": city, "umkreis": radius, "size": 100, "page": page} | ({"was": was} if was else {})
    r = http.get(f"{BASE}/v6/jobs", params=p)
    if r.status_code != 200:
        raise RuntimeError(f"job board answered HTTP {r.status_code}; the unofficial API may have changed")
    return r.json().get("ergebnisliste", [])

def detail(ref: str) -> dict:
    """-> {text, agency}: agency when the board marks the ad as private placement or temporary work"""
    r = http.get(f"{BASE}/v4/jobdetails/" + base64.b64encode(ref.encode()).decode())
    d = r.json() if r.status_code == 200 else {}
    return {"text": re.sub(r"<[^>]+>", " ", d.get("stellenangebotsBeschreibung") or "") + "\n" + (d.get("allianzpartnerUrl") or ""),
            "agency": bool(d.get("istPrivateArbeitsvermittlung") or d.get("istArbeitnehmerUeberlassung"))}

def local_address(places: list[dict], center: tuple[float, float], radius: float) -> str | None:
    """The most frequent address of a firm's ads inside the search area, with a street if any ad has one."""
    near = [p for p in places if p.get("breite") and math.hypot((p["breite"] - center[0]) * 111, (p["laenge"] - center[1]) * 111 * math.cos(math.radians(center[0]))) <= radius + 2]
    fmt = lambda a: ", ".join(x for x in (a.get("strasse"), f"{a['plz']} {a['ort'].split(',')[0]}") if x)
    adr = [p["adresse"] for p in near if p["adresse"].get("plz") and p["adresse"].get("ort")]; pick = [a for a in adr if re.search(r"\w", a.get("strasse") or "")] or adr
    return Counter(map(fmt, pick)).most_common(1)[0][0] if pick else None

def employers(city: str, radius: int, log=print) -> dict[str, dict]:
    """core name -> {name, jobs: [{title, ref, date, home, url, signal}]}"""
    s = cfg("search")["job_board"]
    search(city, radius)                                   # fail early with a clear message
    calls = [(p, None) for p in range(1, s["pages"] + 1)] + [(1, w) for w in s["signal_queries"]]
    def get(a):
        try: return search(city, radius, *a)
        except (RuntimeError, httpx.HTTPError): return []
    with ThreadPoolExecutor(6) as ex: pages = list(ex.map(get, calls))
    sig = re.compile(s["signal_title_pattern"], re.I); not_sig = re.compile(s["signal_title_exclude"], re.I); out = {}; seen = set()
    for j in (j for p in pages for j in p):
        ref, firm = j.get("referenznummer"), j.get("firma")
        if not ref or not firm or ref in seen or (j.get("entfernung") or 0) > radius: continue
        seen.add(ref); t = j.get("stellenangebotsTitel", "")
        out.setdefault(core(firm), {"name": firm, "jobs": [], "places": []})["places"].extend(j.get("stellenlokationen") or [])
        out[core(firm)]["jobs"].append({
            "title": t, "ref": ref, "date": j.get("datumErsteVeroeffentlichung"), "home": bool(j.get("homeofficemoeglich")),
            "url": f"https://www.arbeitsagentur.de/jobsuche/jobdetail/{ref}", "signal": bool(sig.search(t)) and not not_sig.search(t), "ext": j.get("externeURL")})
    pts = [p for f in out.values() if len(f["places"]) == len(f["jobs"]) for p in f["places"] if p.get("breite")]     # ads with one place each
    if pts:
        center = (median(p["breite"] for p in pts), median(p["laenge"] for p in pts)); area = Counter(p["adresse"]["plz"][:2] for p in pts if p["adresse"].get("plz")); total = area.total()
        for f in out.values(): f["address"] = local_address(f["places"], center, radius); f["area"] = [k for k, n in area.items() if n > total * .02]
    for f in out.values(): f.pop("places")
    log(f"{len(seen)} ads, {len(out)} employers")
    return out
