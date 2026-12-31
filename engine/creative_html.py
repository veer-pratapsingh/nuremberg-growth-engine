"""Pictures for the creatives: one motif per angle, drawn in HTML so that every format uses the same one. Type and shapes only, no invented food photos."""
import random, re
from html import escape
from .common.config import ROOT

def e(t: str) -> str:
    """Escape, and keep a number together with its unit."""
    return re.sub(r"(Position|Tag|Rund) (\d)", "\\1\u00a0\\2", re.sub(r"(\d) (€|m²|Uhr|Gerichte)", "\\1\u00a0\\2", escape(t)))
def head(t: str) -> str:
    """The last sentence of a hook is the punchline: it starts its own line."""
    a, dot, b = e(t).rpartition(". "); return f"{a}.<br>{b}" if dot and len(b) > 8 else e(t)
C = {"brand": "#043020", "lime": "#e7fe65", "cream": "#f9ffe9", "pink": "#feaccf"}
FONT = (ROOT / "web/node_modules/@fontsource-variable/figtree/files").as_uri()
CSS = """@font-face{font-family:F;src:url(%s/figtree-latin-wght-normal.woff2);font-weight:300 900}@font-face{font-family:F;src:url(%s/figtree-latin-ext-wght-normal.woff2);font-weight:300 900;unicode-range:U+0100-02FF}
*{box-sizing:border-box;margin:0}body{font-family:F;font-weight:500;line-height:1.3;-webkit-print-color-adjust:exact}
.c{position:relative;overflow:hidden;background:var(--bg);color:var(--fg);display:flex;flex-direction:column;padding:5em 5em 4em;gap:3em;width:var(--w);height:var(--h)}
.wide{flex-direction:row;flex-wrap:wrap;align-content:space-between}.wide .t{flex:1.1;align-self:center}.wide .m{flex:1;height:calc(100%% - 6em)}.wide .f{flex-basis:100%%}.wide:has(.fn){gap:2em 3em}.wide:has(.fn) .m{height:calc(100%% - 13em)}.wide .s{font-size:2.5em}.wide .b{font-size:3em}
.m{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;font-size:1em}.m>*{width:100%%;max-height:100%%}
h1{font-weight:850;font-size:var(--hs);line-height:1.02;letter-spacing:-.025em;text-wrap:balance;hyphens:manual}.b{font-size:3.3em;margin-top:.7em;max-width:24em;text-wrap:pretty}
.f{display:flex;justify-content:space-between;align-items:flex-end;gap:2em;font-size:2.1em}.f b{font-size:1.5em;font-weight:850;letter-spacing:-.03em}.cta{background:var(--fg);color:var(--bg);border-radius:9em;padding:.65em 1.3em;font-weight:700;white-space:nowrap}.wide .fn{flex-basis:100%%;max-width:none}.fn{font-size:2em;opacity:.85;max-width:38em}
.card{background:var(--ac);color:#043020;border-radius:2em;padding:3em}.p{background:#fff;color:#043020;border-radius:1.2em}.r{display:flex;justify-content:space-between;gap:1em}.s{font-size:3em}
""" % (FONT, FONT)

def week(b):
    days = "".join(f'<div class="p a" style="padding:2em 1.2em 3.4em;transform:rotate({r}deg)"><b class=s style="display:block;margin-bottom:1em">{d}</b><svg viewBox="-3 0 66 44" style="width:100%"><path d="M4 26a26 20 0 0 1 52 0v8a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z" fill="#feaccf"/>{"".join(f"<rect x={-2} y={y} width=64 height=6 rx=3 fill=#043020 />" for y in (22, 29, 15)) if d != "Fr" else "<text x=30 y=34 font-size=24 font-weight=850 text-anchor=middle fill=#043020>?</text>"}</svg></div>' for d, r in zip(("Mo", "Di", "Mi", "Do", "Fr"), (-2, 1, -1, 2, -3)))
    return f'<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:1.4em">{days}</div>'
def chat(b):
    msgs = [("Pizza?", 0), ("Hatten wir gestern.", 1), ("Bin für Bowl", 0), ("Wer bestellt?", 1), ("Ich nicht", 0), ("Ich auch nicht", 1)]
    return '<div style="display:grid;gap:1.3em">' + "".join(f'<div class="s a" style="justify-self:{"end" if r else "start"};background:var({"--ac" if r else "--fg"});color:{"#043020" if r else "var(--bg)"};padding:.6em 1.1em;border-radius:1.1em;border-bottom-{"right" if r else "left"}-radius:.2em">{m}</div>' for m, r in msgs) + "</div>"
def inbox(b):
    rows = [("Bestellung bis 10 Uhr!!", 1), ("Ohne Zwiebeln bitte", 1), ("Wer schuldet mir noch Geld?", 1), ("Doch mit Zwiebeln", 1), ("Mittagspause", 0)]
    return '<div class=p style="padding:1.5em 3em">' + "".join(f'<div class="s a" style="padding:.62em 0;border-bottom:.08em solid #0430202e;font-weight:{500 if x else 850};{"text-decoration:line-through;opacity:.55" if x else ""}">{t}</div>' for t, x in rows) + "</div>"
def receipt(b):
    rows = [("Gericht", "9,20 €"), ("Zuschuss, von euch gesetzt", "3,10 €"), ("Zahlt das Team selbst", "6,10 €")]
    return '<div style="max-width:60em;filter:drop-shadow(0 1em 2em #04302033)"><div class=p style="border-radius:0;padding:4em 4em 6em;clip-path:polygon(0 0,100% 0,100% 97%,' + ",".join(f"{100 - i * 5}% {100 if i % 2 else 96}%" for i in range(1, 20)) + ',0 97%)">' + '<b class=s style="display:block;margin-bottom:.8em">Rechenbeispiel</b>' + "".join(f'<div class="s r a" style="padding:.55em 0;border-top:.1em dashed #04302055;{"background:#e7fe65;font-weight:850;margin:0 -.6em;padding-inline:.6em" if i == 1 else ""}"><span>{a}</span><span>{v}</span></div>' for i, (a, v) in enumerate(rows)) + "</div></div>"
def bar(b):
    seg = [("3,10 €", "Firma", 3.1, C["brand"], C["lime"]), ("4,70 € oder mehr", "Mitarbeitende", 4.7, C["pink"], C["brand"])]
    return '<div><div style="display:flex;height:27em;border-radius:3em;overflow:hidden">' + "".join(f'<div class=a style="flex:{w};background:{bg};color:{fg};padding:2em 2.4em;display:flex;flex-direction:column;justify-content:space-between"><b style="font-size:4.8em;line-height:1.05;font-weight:850">{n}</b><span class=s>{t}</span></div>' for n, t, w, bg, fg in seg) + "</div></div>"
def printer(b):
    return '<svg viewBox="0 0 300 200" style="max-width:76em"><g fill="none" stroke="var(--fg)" stroke-width=5 stroke-linejoin=round><path d="M80 70V20h140v50" fill="var(--ac)"/><rect x=40 y=70 width=220 height=80 rx=12 fill="var(--bg)"/><path d="M75 120h150l12 62H63z" fill="#fff" class=a /></g><circle cx=238 cy=92 r=6 fill="var(--fg)"/><g font-family=F font-weight=800 fill="#043020" text-anchor=middle><text x=150 y=150 font-size=17 class=a>Papierstau.</text><text x=150 y=171 font-size=13 font-weight=500 class=a>Wie immer.</text></g></svg>'
def notice(b):
    strips = "".join(f'<div style="writing-mode:vertical-rl;border-left:.12em dashed #04302066;padding:.9em .5em;text-align:center;flex:1;{"transform:translateY(1.2em) rotate(5deg)" if i == 5 else ""}{"visibility:hidden" if i == 2 else ""}">Mittagessen</div>' for i in range(8))
    return f'<div class="p a" data-loose style="max-width:62em;transform:rotate(-2deg);border-radius:.4em;box-shadow:0 1.5em 3em #04302033"><div style="width:2.6em;height:2.6em;border-radius:9em;background:#feaccf;margin:1.8em auto 0;box-shadow:0 .4em .6em #04302044"></div><div style="padding:1.6em 4em 2.6em"><b style="font-size:4.4em;line-height:1.05;font-weight:850;display:block">Gesucht: Büro mit Mittagessen</b><p class=s style="margin-top:.7em">Biete: gute Laune ab 12:30 Uhr.</p></div><div class=s style="display:flex;border-top:.12em dashed #04302066">{strips}</div></div>'
def plan(b):
    return '<svg viewBox="0 0 320 200" style="max-width:84em"><g fill=none stroke="var(--fg)" stroke-width=5><path d="M10 10h300v180H10z"/><path d="M130 10v60M130 100v90M10 110h80M200 100h110M200 100v40"/></g><g font-family=F font-weight=700 font-size=15 fill="var(--fg)" text-anchor=middle><text x=70 y=65>Empfang</text><text x=70 y=158>Meeting</text><text x=220 y=60>Büro</text><text x=165 y=172>Flur</text></g><g class=a><rect x=212 y=112 width=88 height=68 rx=6 fill="var(--ac)" stroke="#043020" stroke-width=3 stroke-dasharray="8 6"/><text x=256 y=141 font-family=F font-weight=700 font-size=14 text-anchor=middle fill="#043020">Kantine</text><text x=256 y=167 font-family=F font-weight=850 font-size=24 text-anchor=middle fill="#043020">0 m²</text></g></svg>'
def diary(b):
    rows = [("Tag 1", "Wieder Curry."), ("Tag 2", "Gespült. Schön warm."), ("Tag 3", "Die Einwegschale von nebenan ist weg."), ("Tag 4", "Ich bin noch da.")]
    return '<div style="display:flex;align-items:center;gap:3em"><svg viewBox="0 0 120 110" style="flex:1"><ellipse cx=60 cy=36 rx=54 ry=17 fill="#043020"/><path d="M6 36c0 44 24 66 54 66s54-22 54-66c-10 13-98 13-108 0z" fill="var(--ac)" stroke="#043020" stroke-width=3 /><g fill="#043020" class=a><circle cx=44 cy=68 r=4 /><circle cx=76 cy=68 r=4 /></g><path d="M48 80q12 10 24 0" fill=none stroke="#043020" stroke-width=3.5 stroke-linecap=round class=a /></svg><div class=p style="flex:1.7;padding:2.4em 3em">' + "".join(f'<p class="s a" style="padding:.5em 0;border-bottom:.08em solid #04302030"><b>{d}:</b> {t}</p>' for d, t in rows) + "</div></div>"
def dots(b):
    rnd, cols, out = random.Random(25), list(C.values()) + ["#0a5b3d", "#fff"], []
    for i in range(25):
        x, y = 30 + i % 5 * 60, 30 + i // 5 * 60; a = rnd.choice([C["brand"], C["pink"], "#0a5b3d", C["lime"]]); c, d = rnd.sample([k for k in cols if k != a], 2); k = rnd.randrange(5)
        inner = {0: f'<path d="M{x - 19} {y}a19 19 0 0 1 38 0z" fill="{c}"/>', 1: f'<circle cx={x} cy={y} r=9 fill="{c}"/>', 2: "".join(f'<circle cx={x + dx} cy={y + dy} r=5 fill="{c}"/>' for dx, dy in ((-8, -6), (8, -4), (0, 9))), 3: f'<path d="M{x} {y - 19}a19 19 0 0 1 0 38z" fill="{c}"/><circle cx={x - 8} cy={y} r=5 fill="{d}"/>', 4: f'<rect x={x - 12} y={y - 4} width=24 height=8 rx=4 fill="{c}" transform="rotate({rnd.randrange(180)} {x} {y})"/>'}[k]
        out.append(f'<g class=a><circle cx={x} cy={y} r=26 fill="#fff" stroke="#043020" stroke-width=2.5 /><circle cx={x} cy={y} r=19 fill="{a}"/>{inner}</g>')
    return f'<svg viewBox="0 0 300 300" style="height:100%">{"".join(out)}</svg>'
def clock(b):
    rows = [("12:05", "Der erste Stuhl rollt."), ("12:07", "Die Herde setzt sich in Bewegung."), ("12:09", "Finance ist schon da."), ("12:30", "Stille. Nur Besteck.")]
    return '<div style="display:grid;gap:1.4em">' + "".join(f'<div class="a" style="display:flex;gap:2.4em;align-items:center;padding-left:{i * 3}em"><b style="font-size:5.4em;font-weight:850;letter-spacing:-.03em;line-height:1">{t}</b><span class=s>{x}</span></div>' for i, (t, x) in enumerate(rows)) + "</div>"
def form(b):
    rows = [("1", "Es muss schmecken.", "zwingend"), ("2", "Es muss ankommen.", "zwingend"), ("3", "Jede Person wählt selbst.", "zwingend"), ("4", "Kantinentablett in Beige.", "entfällt")]
    return '<div class=p style="border-radius:.3em;padding:2.8em 3.4em;border:.3em solid #043020"><p class=s style="font-weight:850;margin-bottom:.7em">Leistungsverzeichnis Mittagessen</p>' + "".join(f'<div class="s a" style="display:grid;grid-template-columns:2em 1fr auto;gap:.6em;padding:.6em 0;border-top:.08em solid #043020"><b>{n}</b><span>{t}</span><span style="background:{"#e7fe65" if v == "zwingend" else "#feaccf"};padding:0 .5em;border-radius:.3em">{v}</span></div>' for n, t, v in rows) + "</div>"
def type_(b): return ""
MOTIF = {"week": week, "chat": chat, "inbox": inbox, "receipt": receipt, "bar": bar, "printer": printer, "notice": notice, "plan": plan, "diary": diary, "dots": dots, "clock": clock, "form": form, "type": type_}

def page(w, h, inner, colors, em, hs, cls="", unit="px"):
    bg, fg, ac = (C[c] for c in colors)
    return f'<meta charset=utf-8><style>{CSS}@page{{size:{w}{unit} {h}{unit};margin:0}}.c{{--bg:{bg};--fg:{fg};--ac:{ac};--w:{w}{unit};--h:{h}{unit};--hs:{hs}em;font-size:{em}{unit}}}</style><div class="c {cls}">{inner}</div>'

def foot(cta="", left="Bella&amp;Bona"): return f'<div class=f><b>{left}</b>' + (f"<span class=cta>{e(cta)}</span>" if cta else "") + "</div>"
def note(b): return f'<p class=fn>{e(b["footnote"])}</p>' if b.get("footnote") else ""
def size(text, big, mid, small): n = len(text); return big if n < 28 else mid if n < 46 else small

def static(b, c, wide=False):
    m = f'<div class=m>{MOTIF[b["motif"]](b)}</div>' if b["motif"] != "type" else ""; t = f'<div class=t><h1>{head(c["headline"])}</h1><p class=b>{e(c["body"])}</p></div>'
    if wide: return page(1200, 627, t + m + note(b) + foot(c["cta"]), b["colors"], 6.6 if m else 8, size(c["headline"], 9, 7.6, 6.6), "wide")
    return page(1080, 1080, t + m + note(b) + foot(c["cta"]), b["colors"], 10.8, size(c["headline"], 9.6, 8, 7) if m else 11)

def slides(b, c):
    n = len(c["slides"]) + 2; dots_ = lambda i: f'<span aria-hidden>{i} / {n}</span>'; bg, fg, ac = b["colors"]; alt = [ac, fg if fg != ac else bg, bg]
    out = [page(1080, 1350, f'<div class=t><h1>{head(c["headline"])}</h1></div><div class=m>{MOTIF[b["motif"]](b)}</div>{note(b)}<div class=f><b>Bella&amp;Bona</b>{dots_(1)}</div>', b["colors"], 10.8, size(c["headline"], 11, 9.4, 8))]
    for i, s in enumerate(c["slides"], 2): out.append(page(1080, 1350, f'<div class=t style="flex:1;display:flex;flex-direction:column;justify-content:center"><h1>{e(s["title"])}</h1><p class=b style="font-size:5em;max-width:18em">{e(s["text"])}</p></div><div class=f><b>Bella&amp;Bona</b>{dots_(i)}</div>', (alt[0], bg if bg != alt[0] and C[bg] != C[alt[0]] and "brand" in (bg, alt[0]) else "cream" if alt[0] == "brand" else "brand", alt[2]) if i % 2 == 0 else (("brand", "cream", "lime") if bg != "brand" else ("cream", "brand", "lime")), 10.8, size(s["title"], 14, 11.5, 10)))
    out.append(page(1080, 1350, f'<div class=t style="flex:1;display:flex;flex-direction:column;justify-content:center"><h1>{e(c["body"])}</h1></div>{note(b)}{foot(c["cta"])}', b["colors"], 10.8, size(c["body"], 12, 11, 8.8)))
    return out

def scenes(b, c):
    """Four 9:16 scenes. Elements with class `a` arrive one after the other; the renderer steps through that animation frame by frame."""
    anim = '<style>@keyframes in{from{opacity:0;transform:translateY(1.2em)}}h1,.a{animation:in .4s cubic-bezier(.23,1,.32,1) both}' + "".join(f".a:nth-of-type({i}),.a:nth-child({i}){{animation-delay:{.12 * i:.2f}s}}" for i in range(1, 7)) + ".c{padding:17em 5em 25em}.t+.m{align-items:flex-start;padding-top:3em}</style>"   # feeds put their own buttons over the top and bottom
    out = []; bg, fg, ac = b["colors"]; flip = ("brand", "cream", "lime") if bg != "brand" else ("lime", "brand", "pink")
    for i, line in enumerate(c["lines"]):
        last = i == len(c["lines"]) - 1; m = f'<div class=m>{MOTIF[b["motif"]](b)}</div>' if i in (0, 2) else ""; mid = "" if m else ' style="flex:1;display:flex;align-items:center"'
        out.append(page(1080, 1920, f'<div class=t{mid}><h1>{head(line)}</h1></div>{m}{note(b) if i == 0 or last else ""}{foot(c["cta"] if last else "", "Bella&amp;Bona")}<p class=fn style="position:absolute;bottom:10em;left:2.5em">{"Stimme: KI-generiert" if last else ""}</p>', b["colors"] if i % 2 == 0 else flip, 13, size(line, 10, 8.8, 7.6) if m else size(line, 13, 11, 9.4)) + anim)
    return out

def postcard(b, c, qr):
    front = page(148, 105, f'<div class=t><h1>{head(c["headline"])}</h1></div><div class=m>{MOTIF[b["motif"]](b)}</div>', b["colors"], .92, size(c["headline"], 13, 11, 9.4), unit="mm")
    back = page(148, 105, f'<div style="display:flex;gap:6em;flex:1"><div style="flex:1.2"><p style="font-size:4.8em;font-weight:800;line-height:1.12">{e(c["body"])}</p><div style="display:flex;gap:2.4em;align-items:center;margin-top:4em"><img src="{qr}" style="width:26em"><p style="font-size:3.1em"><b>{e(c["cta"])}</b><br>Essenszuschuss 2027 berechnen</p></div></div><div style="flex:1;border-left:.15em solid #04302066;padding-left:4em;display:flex;flex-direction:column;justify-content:flex-end;gap:4em">' + '<div style="border-bottom:.15em solid #04302066"></div>' * 4 + f'</div></div>{note(b)}<div class=f><b>Bella&amp;Bona</b><span style="font-size:.9em">Entwurf aus einer Fallstudie, nicht versendet</span></div>', ("cream", "brand", "lime"), .92, 6, unit="mm")
    return front, back
