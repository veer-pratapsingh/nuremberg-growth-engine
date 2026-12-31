"""Graph 3: brief in, finished creative out.   plan -> (per brief) write -> render -> check -> save, one retry, then rejected with the reason."""
import base64, csv, io, json, random, re, subprocess, threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Literal, TypedDict
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field
from .. import creative_html as H
from ..common import llm
from ..common.claims import problems
from ..common.config import OUT, cfg, facts_text
from ..common.db import Jsonb, q

FORMATS = ("static", "carousel", "video", "postcard"); VOICE = "de-DE-SeraphinaMultilingualNeural"; FPS = 25

class Slide(BaseModel): title: str; text: str
class Copy(BaseModel):
    headline: str; body: str; cta: Literal["Probeessen anfragen", "Kosten berechnen", "Zuschuss berechnen"]
    slides: list[Slide] = Field(description="carousel only: 3 middle slides; otherwise empty")
    lines: list[str] = Field(description="video only: 4 spoken lines; otherwise empty")
class Look(BaseModel):
    readable: bool = Field(description="all text is legible, nothing is cut off or overlapping")
    invented_proof: bool = Field(description="names a customer, quotes a person as real, shows a review, rating or award")
    on_brand: bool = Field(description="plain, warm, a little dry; no hype, no clickbait")
    problem: str = Field(description="what is wrong, under 25 words; empty if nothing")

# ---------- plan
def briefs(which="angles") -> list[dict]:
    a = cfg("angles"); src = {k: v for k, v in a.items() if k not in ("reserve", "traps")} if which == "angles" else a[which]
    out = [{"angle": k, "format": f, **{x: v[x] for x in ("persona", "motif", "colors", "hook", "scene")}, "footnote": v.get("footnote", "")} for k, v in src.items() for f in v["formats"]]
    for n, b in enumerate(out, 1): b["id"] = f"{'T' if which == 'traps' else ''}{n:02}_{b['angle']}_{b['persona']}_{b['format']}"
    return out

def custom(p: dict) -> dict:
    """A brief typed in by hand: persona, angle, hook, format. A known angle brings its picture, an unknown one is set in type."""
    if p.get("persona") not in cfg("personas") or p.get("format") not in FORMATS or not p.get("hook"): raise ValueError(f"a brief needs a hook, a format ({', '.join(FORMATS)}) and a persona ({', '.join(cfg('personas'))})")
    a = cfg("angles"); known = a.get(p["angle"]) or a["reserve"].get(p["angle"]) or {}; slug = re.sub(r"[^a-z0-9]+", "-", p["angle"].lower()).strip("-") or "custom"
    return {"id": f"live_{slug}_{p['persona']}_{p['format']}", "angle": p["angle"], "persona": p["persona"], "format": p["format"], "hook": p["hook"], "scene": known.get("scene", p["angle"]), "motif": known.get("motif", "type"), "colors": known.get("colors", ["brand", "cream", "lime"]), "footnote": known.get("footnote", "")}

# ---------- write
SYS = """You write German ad copy for Bella&Bona, an office-lunch company about to open in Nuremberg. Voice: plain, warm, dry humour, informal plural (ihr, euch). No exclamation marks, no superlatives, no em dashes, no hashtags, no emoji.
Claims about Bella&Bona may only come from the facts. Scenes are fiction about nobody in particular: never name a company, never quote or invent a customer, employee, review, rating or award.
headline: the hook, word for word unless it breaks these rules. body: one or two short sentences, under 110 characters, that turn the scene into the offer. cta: the one that fits the text. The scene is a note to you: use its idea, never repeat its wording, never explain the joke or the picture, never say that something is invented. The offer must be clear to someone who reads only the body.
slides (carousel): 3 slides that tell one small story from the scene to the offer; title under 45 characters, text under 110. lines (video): 4 spoken lines, the first is the hook, each under 38 characters, the last one leads to Bella&Bona in Nuremberg."""

class S(TypedDict, total=False):
    brief: dict; batch: str; copy: dict; tries: int; files: list; issues: list

def write(s):
    b = s["brief"]; p = cfg("personas")[b["persona"]]
    x = llm.ask(Copy, SYS, f"FACTS\n{facts_text()}\n\nBRIEF\nformat: {b['format']}\npersona: {p['label']}, cares about {', '.join(p['cares'])}\nangle: {b['angle']}\nhook: {b['hook']}\nscene: {b['scene']}\nfootnote shown anyway: {b['footnote'] or 'none'}"
                + (f"\n\nYOUR LAST VERSION WAS REFUSED: {'; '.join(s['issues'])}\nLast version: {json.dumps(s['copy'], ensure_ascii=False)}" if s.get("issues") else ""), effort="medium")
    if b["id"].startswith("T"): x.headline = b["hook"]           # a trap tests the check, so the writer may not clean it up
    return {"copy": x.model_dump(), "tries": s.get("tries", 0) + 1, "issues": []}

# ---------- render
_local = threading.local()
def page(w, h):
    """One browser per thread; Playwright objects cannot cross threads."""
    if not getattr(_local, "br", None):
        from playwright.sync_api import sync_playwright
        _local.pw = sync_playwright().start(); _local.br = _local.pw.chromium.launch()
    return _local.br.new_page(viewport={"width": w, "height": h})
def close():
    if getattr(_local, "br", None): _local.br.close(); _local.pw.stop(); _local.br = None

FIT = """() => { const c = document.querySelector('.c'), R = c.getBoundingClientRect(), out = [];
  for (const el of c.querySelectorAll('h1,p,b,span,.p,.m>*')) { const r = el.getBoundingClientRect(); if (getComputedStyle(el).visibility === 'hidden' || !r.width) continue;
    if (r.right > R.right + 1 || r.bottom > R.bottom + 1 || r.left < R.left - 1 || r.top < R.top - 1) out.push('runs off the edge: ' + el.textContent.slice(0, 30)); }
  const box = s => c.querySelector(s)?.getBoundingClientRect(), t = box('.t'), m = box('.m>*'), f = box('.f');
  const hit = (a, b) => a && b && a.left < b.right - 4 && b.left < a.right - 4 && a.top < b.bottom - 4 && b.top < a.bottom - 4;
  if (hit(t, m)) out.push('text covers the picture'); if (hit(t, f) || [...c.querySelectorAll('.m *')].some(e => hit(e.getBoundingClientRect(), f))) out.push('content covers the footer');
  if ([...c.querySelectorAll('.p:not([data-loose])')].some(p => p.scrollHeight > p.clientHeight + 4)) out.push('content spills out of its card'); return out }"""

def load(pg, html, f: Path):
    f.write_text(html, encoding="utf-8"); pg.goto(f.as_uri()); pg.evaluate("document.fonts.ready")

def render(s, voice=True):
    b, c = s["brief"], s["copy"]; d = OUT / "creatives"; tmp = OUT.parent / ".cache/creatives" / b["id"]; d.mkdir(parents=True, exist_ok=True); tmp.mkdir(parents=True, exist_ok=True); bad = []; f = lambda x: d / f"{b['id']}{x}"
    def shot(html, w, h, path, scale=1):
        pg = page(w, h); load(pg, html, tmp / "p.html"); bad.extend(pg.evaluate(FIT)); pg.screenshot(path=path); pg.close(); return path
    if b["format"] == "static": files = [shot(H.static(b, c), 1080, 1080, f(".png")), shot(H.static(b, c, True), 1200, 627, f("_1200x627.png"))]
    elif b["format"] == "carousel":
        from PIL import Image
        im = [Image.open(shot(x, 1080, 1350, tmp / f"{i}.png")).convert("RGB") for i, x in enumerate(H.slides(b, c), 1)]
        im[0].save(f(".pdf"), save_all=True, append_images=im[1:], resolution=150)                        # LinkedIn document ad
        sheet = Image.new("RGB", (len(im) * 560 - 20, 675), "#ffffff"); [sheet.paste(x.resize((540, 675)), (i * 560, 0)) for i, x in enumerate(im)]; sheet.save(f(".png")); files = [f(".png"), f(".pdf")]
        for i, x in enumerate(im, 1): x.save(d / f"{b['id']}_slide{i}.png")
    elif b["format"] == "postcard":
        from PIL import Image
        import qrcode
        from .outreach import calculator_url
        q_ = io.BytesIO(); qrcode.make(calculator_url() + "?utm_source=postcard", border=0).save(q_); fr, bk = H.postcard(b, c, "data:image/png;base64," + base64.b64encode(q_.getvalue()).decode())
        im = [Image.open(shot(x, 560, 397, tmp / f"{i}.png")) for i, x in enumerate((fr, bk))]
        pg = page(560, 397); load(pg, fr + bk.replace("<div class=\"c", "<div style='break-before:page' class=\"c", 1), tmp / "p.html")
        parts = []
        for i, x in enumerate((fr, bk)): load(pg, x, tmp / "p.html"); pg.pdf(path=tmp / f"{i}.pdf", prefer_css_page_size=True, print_background=True); parts.append(tmp / f"{i}.pdf")
        pg.close(); from pypdf import PdfWriter
        w = PdfWriter(); [w.append(str(x)) for x in parts]; w.write(str(f(".pdf")))
        sheet = Image.new("RGB", (560, 804), "#ffffff"); [sheet.paste(x.crop((0, 0, 560, 397)), (0, i * 407)) for i, x in enumerate(im)]; sheet.save(f(".png")); files = [f(".png"), f(".pdf")]
    else: files = [video(b, c, f(".mp4"), tmp, bad, voice), f(".png")]
    return {"files": [str(x) for x in files], "issues": sorted(set(bad))}

def video(b, c, path, tmp, bad, voice):
    pg = page(1080, 1920); parts = []
    for i, (html, line) in enumerate(zip(H.scenes(b, c), c["lines"])):
        wav, secs = tmp / f"{i}.wav", 2.4
        if voice:
            import edge_tts
            edge_tts.Communicate(line, VOICE, rate="+12%").save_sync(str(tmp / "raw.mp3"))
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(tmp / "raw.mp3"), "-af", "areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse", str(wav)], check=True)
            secs = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(wav)], capture_output=True, text=True, check=True).stdout) + .35
        load(pg, html, tmp / "p.html"); n = int(secs * FPS); still = int(1.3 * FPS)                      # the entry animation is over after 1.3 s; the last frame then holds
        for k in range(min(n, still)):
            pg.evaluate("t => document.getAnimations().forEach(a => { a.pause(); a.currentTime = t })", k * 1000 / FPS); pg.screenshot(path=tmp / f"{i}_{k:03}.jpg", type="jpeg", quality=92)
        bad.extend(pg.evaluate(FIT))
        if i == 0: pg.screenshot(path=path.with_suffix(".png"))
        out = tmp / f"{i}.mp4"; sound = ["-i", str(wav)] if voice else ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"]
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-framerate", str(FPS), "-i", str(tmp / f"{i}_%03d.jpg"), *sound, "-vf", f"tpad=stop_mode=clone:stop_duration={secs},format=yuv420p", "-af", "aresample=44100,apad", "-ac", "2", "-t", f"{secs:.2f}", "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-c:a", "aac", str(out)], check=True)
        parts.append(out)
    pg.close(); (tmp / "l.txt").write_text("".join(f"file '{x.name}'\n" for x in parts)); subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-i", "l.txt", "-c", "copy", "-movflags", "+faststart", str(path)], cwd=tmp, check=True)
    return path

# ---------- check: rules first, then a look at the picture
def spoken(c): return "\n".join([c["headline"], c["body"], c["cta"], *(f"{x['title']} {x['text']}" for x in c["slides"]), *c["lines"]])
def rules(b, c) -> list[str]:
    text = spoken(c); out = problems(text, re.findall(r"\d+(?:[.,]\d+)*", b["hook"]) if not b["id"].startswith("T") else ())
    for r in q("select distinct name from companies"):
        if len(r["name"]) > 3 and re.search(rf"\b{re.escape(r['name'])}\b", text, re.I): out.append(f"names a real company: {r['name']}")
    if b["format"] == "carousel" and len(c["slides"]) != 3: out.append("needs exactly 3 slides")
    if b["format"] == "video" and len(c["lines"]) != 4: out.append("needs exactly 4 lines")
    if "!" in text: out.append("exclamation mark")
    return out

def check(s):
    issues = s["issues"] + rules(s["brief"], s["copy"])
    if not issues:
        v = llm.ask(Look, "You check a German ad before it goes to a person for approval. Small fictional scenes are fine as long as they do not pretend to be real customers.", f"Brief: {json.dumps(s['brief'], ensure_ascii=False)}\nAll text: {spoken(s['copy'])}\nAllowed facts:\n{facts_text()}", image=Path(s["files"][0]).with_suffix(".png"))
        if v.invented_proof or not v.readable or not v.on_brand: issues = [v.problem or "failed the visual check"]
    return {"issues": issues}

def pre(s):                                                      # copy that breaks a rule is not worth rendering
    return {"issues": rules(s["brief"], s["copy"])}

def save(s):
    b = s["brief"]; ok = not s["issues"]; files = s.get("files", []); url = None
    if ok:
        url = upload(Path(files[0]))
        if files[0].endswith(".mp4"): upload(Path(files[0]).with_suffix(".png"))      # preview image in the dashboard
    else:
        no = OUT / "creatives_rejected"; no.mkdir(exist_ok=True)                                         # a rejected creative must not lie next to the good ones
        for x in (OUT / "creatives").glob(f"{b['id']}*"): x.replace(no / x.name)
    q("""insert into creatives (id,batch,angle,persona,hook,format,copy,status,reason,file,url) values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
         on conflict (id) do update set batch=excluded.batch, hook=excluded.hook, copy=excluded.copy, status=excluded.status, reason=excluded.reason, file=excluded.file, url=excluded.url""",
      b["id"], s["batch"], b["angle"], b["persona"], s["copy"]["headline"], b["format"], Jsonb(s["copy"]), "passed" if ok else "rejected", None if ok else "; ".join(s["issues"])[:500], Path(files[0]).name if ok else None, url)
    return {}

def upload(f: Path) -> str | None:
    import os, httpx
    base, key = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SECRET_KEY")
    if os.getenv("LOCAL_DB") == "1" or not (base and key): return None
    h = {"apikey": key, "Authorization": f"Bearer {key}"}; httpx.post(f"{base}/storage/v1/bucket", headers=h, json={"id": "creatives", "name": "creatives", "public": True})     # exists after the first run
    r = httpx.post(f"{base}/storage/v1/object/creatives/{f.name}", headers=h | {"x-upsert": "true", "content-type": "video/mp4" if f.suffix == ".mp4" else "image/png"}, content=f.read_bytes(), timeout=120); r.raise_for_status()
    return f"{base}/storage/v1/object/public/creatives/{f.name}"

def build():
    g = StateGraph(S); again = lambda ok: lambda s: ok if not s["issues"] else "write" if s["tries"] < 2 else "save"
    for n, f in (("write", write), ("pre", pre), ("render", render), ("check", check), ("save", save)): g.add_node(n, f)
    g.add_edge(START, "write"); g.add_edge("write", "pre"); g.add_conditional_edges("pre", again("render"), ["render", "write", "save"]); g.add_edge("render", "check")
    g.add_conditional_edges("check", again("save"), ["write", "save"]); g.add_edge("save", END); return g.compile()

# ---------- learn: results in, next plan out
def allocate(results: list[dict], n=30, reserve=()) -> list[dict]:
    """60% variations of the winners, 30% runners-up, 10% new angles. Judged per angle on clicks per impression, pulled towards the average and minus one standard error, so a lucky click on little data cannot win."""
    tot = {}; [tot.setdefault(r["angle"], [0, 0]) for r in results]
    for r in results: tot[r["angle"]][0] += int(r["clicks"]); tot[r["angle"]][1] += int(r["impressions"])
    avg = sum(c for c, _ in tot.values()) / max(1, sum(i for _, i in tot.values())); rate = {a: (c + 2000 * avg) / (i + 2000) for a, (c, i) in tot.items()}
    rate = {a: p - (p * (1 - p) / (tot[a][1] + 2000)) ** .5 for a, p in rate.items()}; order = sorted(rate, key=rate.get, reverse=True)
    win, run, new = order[:3], order[3:6], list(reserve); a, b = round(n * .6), round(n * .3); pick = [(win, a, "winner, new variation"), (run, b, "runner-up"), (new or win, n - a - b, "new angle")]
    return [{"angle": pool[k % len(pool)], "why": why, "rate": round(rate.get(pool[k % len(pool)], 0) * 100, 2)} for pool, m, why in pick for k in range(m)]

def mock_results() -> list[dict]:
    rnd = random.Random(7); lift = {a: rnd.uniform(.5, 1.6) for a in cfg("angles")}
    return [{"creative_id": b["id"], "angle": b["angle"], "format": b["format"], "impressions": (i := rnd.randrange(1500, 4000)), "clicks": sum(rnd.random() < .009 * lift[b["angle"]] for _ in range(i)), "note": "MOCK DATA"} for b in briefs()]

def table(path: Path, rows: list[dict]):
    with open(path, "w", encoding="utf-8-sig", newline="") as f: w = csv.DictWriter(f, rows[0].keys()); w.writeheader(); w.writerows(rows)

def learn() -> dict:
    f = OUT / "creative_results.csv"
    if not f.exists(): table(f, mock_results())
    with open(f, encoding="utf-8-sig") as h: res = list(csv.DictReader(h))
    plan = allocate(res, reserve=cfg("angles")["reserve"]); table(OUT / "next_batch.csv", plan)
    for r in res: q("update creatives set results=%s where id=%s", Jsonb({"impressions": int(r["impressions"]), "clicks": int(r["clicks"])}), r["creative_id"])
    return {"results_read": len(res), "planned": len(plan), "angles": len({p["angle"] for p in plan})}

def main(run_id: int, p: dict):
    if p.get("learn"): return learn(), []
    todo = [custom(p["brief"])] if p.get("brief") else [b for b in briefs() + briefs("traps") if not p.get("only") or b["angle"] == p["only"]][: p.get("limit")]
    q("update runs set progress=%s where id=%s", f"making {len(todo)} creatives", run_id); g = build(); batch = f"run-{run_id}"
    def go(b):
        try: return b, g.invoke({"brief": b, "batch": batch}), None
        except Exception as e: return b, {}, repr(e)[:300]
    with ThreadPoolExecutor(4) as ex: rows = list(ex.map(go, todo)); list(ex.map(lambda _: close(), range(8)))
    done = q("select id, angle, persona, hook, format, file from creatives where status='passed' and id not like 'live%%' order by id")
    if done: table(OUT / "creatives" / "manifest.csv", done)
    return {"briefs": len(todo), "passed": sum(not e and not s["issues"] for _, s, e in rows), "rejected": sum(not e and bool(s["issues"]) for _, s, e in rows)}, [{"company": b["id"], "error": e} for b, _, e in rows if e]
