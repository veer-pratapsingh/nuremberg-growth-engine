"""Graph 4: every new calculator sign-up gets the same enrichment and score as a researched company, so sales sees who is behind it."""
import re
from ..common.config import cfg
from ..common.db import Jsonb, one, q
from ..common.web_tools import host
from . import leads

FREEMAIL = re.compile(r"^(gmail|googlemail|gmx|web|t-online|outlook|hotmail|live|icloud|yahoo|freenet|posteo|mailbox|proton(mail)?|aol|resend)\.", re.I)

def main(run_id: int, p: dict):
    counts, errors = {"signups": 0, "linked": 0, "no_company_site": 0}, []
    for r in q("select * from inbound where enriched_at is null order by id limit 20"):
        counts["signups"] += 1; dom = r["email"].split("@")[1].lower(); q("update runs set progress=%s where id=%s", f"looking up {r['company']}", run_id)
        try:
            cid = r["company_id"] or (None if FREEMAIL.match(dom) else link(r, dom, run_id))      # known already when the sign-up came through a letter
            if cid:
                q("update inbound set company_id=%s where id=%s", cid, r["id"]); q("update consents set company_id=%s where inbound_id=%s", cid, r["id"])
                c = one("select score, why from companies where id=%s", cid); hot = float(c["score"] or 0) >= cfg("scoring")["qualify_min_score"]
                q("update pipeline set next_step=coalesce(next_step, '') || %s where inbound_id=%s and status='new lead'", f" (score {float(c['score']):g}{', call first' if hot else ''})", r["id"]); counts["linked"] += 1
            else: counts["no_company_site"] += 1
        except Exception as e: errors.append({"company": r["company"], "error": repr(e)[:200]})          # marked as done below: one bad website is not retried forever
        q("update inbound set enriched_at=now() where id=%s", r["id"])
    return counts, errors

def link(r: dict, dom: str, run_id: int) -> int | None:
    if known := one("select id from companies where domain=%s order by id limit 1", dom): return known["id"]
    page = leads.web.fetch(f"https://www.{dom}/")
    if page["status"] != "ok": page = leads.web.fetch(f"https://{dom}/")
    if page["status"] != "ok" or not host(page["url"]).endswith(dom): return None
    city = cfg("market")["city"]; x = leads.enrich_company({"core": r["company"].lower(), "name": r["company"], "domain": dom, "website": page["url"], "jobs": []}, city)
    pts, parts, why = leads.score(x, x["signals"])
    return one("""insert into companies (domain,name,city,website,address,industry,industry_fit,headcount_band,headcount_note,onsite_share,canteen,contact_name,contact_role,contact_source,evidence,score,breakdown,why,run_id)
        values (%s,%s,'inbound',%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) returning id""", dom, x["name"], x["website"], x["address"], x["industry"], x["industry_fit"], x["headcount_band"], x["headcount_note"], x["onsite_share"], x["canteen"],
        x["contact_name"], x["contact_role"], x["contact_source"], Jsonb(x["evidence"]), pts, Jsonb(parts), why, run_id)["id"]
