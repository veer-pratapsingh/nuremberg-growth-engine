"""Numbers and 30-day plan: calculates config/plan.yaml and writes docs/numbers_and_30_day_plan.pdf (one A4 page). Usage: python scripts/onepager.py"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))
from engine.common.config import ROOT, cfg

def model(p, **over):
    b, c, s = p["base"] | over, p["cost"], p["supply"]
    n = round(s["after_exclusions"] * s["fit_rate"]); t = b["tasting_offices"]
    replies = {"letters": (n - t) * b["letter_reply"], "tastings": t * b["tasting_reply"], "postcards": n * b["postcard_reply"]}
    li, meta = b["linkedin_budget"] / b["linkedin_cpl"], b["meta_budget"] / b["meta_cpl"]
    q = {"post": sum(replies.values()) * b["reply_to_qualified"], "intro": b["introductions"] * b["introduction_to_qualified"], "linkedin": li * b["linkedin_to_qualified"], "meta": meta * b["meta_lead_to_qualified"]}
    spend = {"linkedin": b["linkedin_budget"], "meta": b["meta_budget"], "letters": n * c["letter"], "postcards": n * c["postcard"], "tastings": (t + c["tastings_on_request"]) * c["tasting"], "vans": c["van_tours"] * c["van_tour"], "tools": sum(p["tools"].values())}
    total, leads = sum(spend.values()), sum(q.values())
    tasting = c["tasting"] + c["van_tour"] / 15
    extra = {"Introduction, with a tasting": tasting / b["introduction_to_qualified"], "One more fitting letter": c["letter"] / b["letter_reply"] / b["reply_to_qualified"], "Follow-up postcard": c["postcard"] / b["postcard_reply"] / b["reply_to_qualified"],
             "LinkedIn document ad": b["linkedin_cpl"] / b["linkedin_to_qualified"], "Unannounced tasting": tasting / b["tasting_reply"] / b["reply_to_qualified"], "Meta ad": b["meta_cpl"] / b["meta_lead_to_qualified"]}
    return dict(contacted=n, replies=replies, forms=li, meta=meta, q=q, spend=spend, total=total, leads=leads, cpl=total / leads, cpl_time=(total + c["sales_hours"] * c["sales_hour"]) / leads, extra=extra)

eur = lambda x: f"€{x:,.0f}"
near = lambda x, to=10: eur(round(x / to) * to)
row = lambda *c: "<tr>" + "".join(f"<td>{x}</td>" for x in c) + "</tr>"

def html(p):
    m, s, b, c = model(p), p["supply"], p["base"], p["cost"]; sp, q = m["spend"], m["q"]; r = sum(m["replies"].values())
    sc = {"Low": model(p, **p["scenarios"]["low"]), "Base, no introductions": model(p, **p["scenarios"]["no introductions"]), "Base": m, "High": model(p, **p["scenarios"]["high"])}
    k = p["customer"]; order = k["people"] * k["days"] * k["share"] * k["meal"]; keep = order * k["margin"]
    pct = lambda x: f"{x * 100:.0f}%"
    return f"""<!doctype html><meta charset=utf-8><title>Nuremberg: numbers and 30-day plan</title><style>
@page{{size:A4;margin:0}} *{{box-sizing:border-box;margin:0}} :root{{--ink:#043020;--soft:#e5ffa6;--line:#c9d6cf}}
body{{font:8.3pt/1.32 Figtree,"Segoe UI",sans-serif;color:var(--ink);width:210mm;padding:9mm 11mm}}
h1{{font-size:17pt;line-height:1.1;font-weight:700}} h2{{font-size:9.6pt;margin:2.6mm 0 .8mm}} .lead{{margin-top:1.4mm;font-size:9pt}}
.two{{display:grid;grid-template-columns:1fr 1fr;gap:0 7mm}} table{{width:100%;border-collapse:collapse}} td{{padding:.55mm 1.2mm .55mm 0;border-bottom:.2mm solid var(--line);vertical-align:top}}
td.n,.r td:last-child,.r3 td:nth-child(n+2){{text-align:right;white-space:nowrap}} .sum td{{font-weight:700;background:var(--soft);border:0;padding-left:1mm}} .f td:first-child{{width:36%}} .src{{font-size:6.9pt;line-height:1.3;margin-top:2mm;border-top:.2mm solid var(--line);padding-top:1mm}}</style>
<h1>Nuremberg: 20 qualified leads in 30 days for about {near(m['total'], 100)}</h1>
<p class=lead>That is <b>{near(m['cpl'])} per qualified lead</b>, or {near(m['cpl_time'])} with {c['sales_hours']} hours of sales time. Supply and the lead engine's cost are measured on our own run. Reply rates are assumptions, and week 2 exists to replace them.</p>
<div class=two><div><h2>Funnel</h2><table class=f>
{row(f"<b>{s['employers']:,}</b> employers found", "Measured: 4,280 live job ads within 25 km")}
{row(f"<b>{m['contacted']}</b> contacted by letter", f"{s['after_exclusions']} left after exclusions, {pct(s['fit_rate'])} fit. We measured 34% on the first 150, which were the busiest employers")}
{row(f"<b>{r:.0f}</b> replied", f"{pct(b['letter_reply'])} of letters (the top of a vendor's 0.5–2% range), {pct(b['postcard_reply'])} of postcards, {pct(b['tasting_reply'])} of {b['tasting_offices']} offices given an unannounced lunch")}
{row(f"<b>{q['post']:.1f}</b> qualified from post", f"{pct(b['reply_to_qualified'])}: a named decision-maker agrees to talk")}
{row(f"<b>{q['intro']:.0f}</b> from introductions", f"{b['introductions']} asked of today's customers with a Nuremberg site, half agree")}
{row(f"<b>{q['linkedin']:.1f}</b> from LinkedIn", f"{m['forms']:.0f} forms at {eur(b['linkedin_cpl'])}, {pct(b['linkedin_to_qualified'])} qualify")}
{row(f"<b>{q['meta']:.1f}</b> from Meta", "Bought to compare ad angles cheaply, not for leads")}
<tr class=sum><td>{m['leads']:.0f} qualified</td><td></td></tr></table></div>
<div><h2>Budget, 30 days</h2><table class=r>
{row("LinkedIn document ads", eur(sp['linkedin']))}{row("Meta angle test", eur(sp['meta']))}{row(f"{m['contacted']} letters at €{c['letter']:.2f}", eur(sp['letters']))}{row(f"{m['contacted']} postcards at €{c['postcard']:.2f}", eur(sp['postcards']))}
{row(f"{b['tasting_offices'] + c['tastings_on_request']} office tastings at {eur(c['tasting'])}", eur(sp['tastings']))}{row(f"{c['van_tours']} van tours from Munich", eur(sp['vans']))}{row("Tools", eur(sp['tools']))}
<tr class=sum><td>Total</td><td>{eur(m['total'])}</td></tr></table>
<h2>Running cost of the four builds, per month</h2><p>{near(sp['tools'])}: {", ".join(f"{k} {eur(v)}" for k, v in p['tools'].items())}. Claude writes letters and ads and stops at its limit. Reading every company with Claude too would cost about €55.</p></div></div>
<div class=two><div><h2>How wrong could this be?</h2><table class=r3>{row("", "Leads", "Per lead")}{"".join(row(k, f"{v['leads']:.0f}", near(v['cpl'])) for k, v in sc.items())}</table>
<p style="margin-top:1mm">Low halves the letter and postcard replies, brings two introductions and makes ads 40% dearer.</p></div>
<div><h2>Cost of one more qualified lead</h2><table class=r>{"".join(row(k, near(v)) for k, v in sorted(m['extra'].items(), key=lambda x: x[1]))}</table>
<p style="margin-top:1mm">So we ask for introductions first and use up the letter list. LinkedIn fills the gap once that list is exhausted.</p></div></div>
<h2>If a lead costs twice as much</h2><p>We check on day 10. Meta stops, LinkedIn keeps only its best angle, and that money goes to letters within 40 km. The offer becomes a free tasting instead of a demo, and we ask for more introductions.</p>
<div class=two><div><h2>30-day plan</h2><table>
{row("<b>Week&nbsp;1</b>", "Lead engine runs and a person checks the list. Calculator live. All letters posted by day 5, since post is answered late. Introductions requested. Four ad angles start.")}
{row("<b>Week&nbsp;2</b>", "20 unannounced tastings. Weakest angle paused. Every calculator sign-up answered within 24 hours. Day 10 check.")}
{row("<b>Week&nbsp;3</b>", "Postcards. Tastings on request. More unannounced tastings only if 5 of 20 offices replied.")}
{row("<b>Week&nbsp;4</b>", "Lead engine reruns for new signals. Budget to the cheapest path. Qualified leads handed to sales.")}</table></div>
<div><h2>First three experiments</h2><table>
{row("<b>Offer</b>", "Unannounced lunch or lunch on request. The unannounced one wins at 5 replies from 20 offices.")}
{row("<b>Angle</b>", f"Four ad angles, judged on click rate. About {m['forms'] + m['meta']:.0f} forms are too few to judge more.")}
{row("<b>Capture</b>", "LinkedIn's own form or our calculator page, judged on cost per qualified lead.")}</table>
<h2>Does it pay back?</h2><p>One office with {k['people']} people orders about {near(order, 100)} a month ({k['days']} days, {pct(k['share'])} eat, €{k['meal']:.2f} a meal). At an assumed {pct(k['margin'])} margin that leaves {near(keep)}. Two such customers from {m['leads']:.0f} leads pay back the test in {m['total'] / keep / 2:.0f} months.</p></div></div>
<h2>Compliance: what German law stops this engine from doing</h2><table>
{row("<b>Email, LinkedIn</b>", "UWG §7 requires prior consent, also between businesses. The database refuses to release an email or LinkedIn message without a confirmed opt-in. A connection note without an offer needs only a person's approval.")}
{row("<b>Phone, AI voice</b>", "No cold calls. The AI agent calls only people who ticked the call box, says it is an AI, and records only after a yes (StGB §201).")}
{row("<b>Post</b>", "Allowed until someone objects, so it is our cold channel. Objections go on a block list that every draft and release checks.")}
{row("<b>GDPR</b>", "We store name, role and public source under legitimate interest. First contact carries the notice and the right to object. Our database is in the EU with access by role. OpenAI, Anthropic, ElevenLabs and Resend also process data in the US and need contracts first. A lawyer signs off before launch.")}</table>
<p class=src>Sources: own run of 31 Dec 2026. LinkedIn document ads $142 and Facebook $166 per lead: Metadata B2B benchmarks 2026, US dollars taken 1:1; German estimates range from €40 to about €200. Cold letter replies 0.5–2%: Best ADRESS, a vendor. Postage €1.15 from 1 Jan 2027: Deutsche Post. No source exists for tastings, postcards or introductions. Tool prices: vendor pages, Dec 2026. Recalculate with <i>python scripts/onepager.py</i>.</p>"""

if __name__ == "__main__":
    from playwright.sync_api import sync_playwright
    from pypdf import PdfReader
    p = cfg("plan"); m = model(p); assert "{" not in html(p).split("</style>")[1], "unfilled value in the text"; out = ROOT / "docs/numbers_and_30_day_plan.pdf"
    with sync_playwright() as w:
        b = w.chromium.launch(); g = b.new_page(); g.set_content(html(p)); g.pdf(path=str(out), prefer_css_page_size=True, print_background=True)
        g.set_viewport_size({"width": 794, "height": 1123}); fits = g.evaluate("document.body.getBoundingClientRect().height") / 1123; b.close()
    assert len(PdfReader(out).pages) == 1, "must fit on one page"
    (ROOT / "web/public").mkdir(exist_ok=True); (ROOT / "web/public/plan.pdf").write_bytes(out.read_bytes())       # linked in the dashboard
    print(f"{m['leads']:.1f} leads, €{m['total']:,.0f}, €{m['cpl']:.0f} each, page {fits:.0%} full -> {out}")
    for k, v in p["scenarios"].items(): x = model(p, **v); print(f"  {k}: {x['leads']:.1f} leads, €{x['cpl']:.0f}")
