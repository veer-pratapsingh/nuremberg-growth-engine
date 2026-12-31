"use client";
import { Fragment, useState } from "react";
import { saveCsv, sb, useRows, words, type Company } from "@/lib/ops"; import { Source, State } from "./ui"; import { Weights } from "./weights";

const table = (rows: Company[]) => rows.map((c) => ({ rank: c.rank, company: c.name, score: Number(c.score), why: Object.entries(c.breakdown).map(([k, v]) => `${words(k)} ${v}`).join(", "), website: c.website, address: c.address, industry: c.industry, on_site: c.headcount_band, on_site_note: c.headcount_note, canteen: c.canteen, contact: c.contact_name, contact_role: c.contact_role, contact_source: c.contact_source, signals: c.signals.map((s) => `${s.detail}${s.seen_on ? ` (${s.seen_on})` : ""}`).join(" | "), signal_sources: c.signals.map((s) => s.url).filter(Boolean).join(" | "), evidence: Object.entries(c.evidence).filter(([, e]) => e?.quote).map(([k, e]) => `${words(k)}: ${e.quote} [${e.url}]`).join(" | ") }));

export function Leads({ canDecide }: { canDecide: boolean }) {
  const cities = useRows<{ city: string }>("cities", () => sb().from("companies").select("city")), [pick, setPick] = useState(""), [open, setOpen] = useState<number | null>(null);
  const count = (cities.rows ?? []).reduce<Record<string, number>>((a, r) => ({ ...a, [r.city]: (a[r.city] ?? 0) + 1 }), {}), names = Object.keys(count).sort((a, b) => count[b] - count[a]), city = pick || names[0] || "";
  const { rows, error } = useRows<Company>(`leads-${city}`, () => sb().from("companies").select("*,signals(type,detail,quote,url,seen_on)").eq("city", city).order("rank"));
  return (<>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><h1 className="text-2xl font-bold">{rows?.length ? `${rows.length} companies in ${city}` : "Companies"}</h1>
      <div className="flex flex-wrap items-center gap-4">{!!rows?.length && <button className="btn btn-small btn-quiet" onClick={() => saveCsv(`companies_${city}.csv`, table(rows))}>Download as table</button>}
      {names.length > 1 && <label className="flex items-center gap-2">City<select className="field w-auto" value={city} onChange={(e) => setPick(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select></label>}</div></div>
    {canDecide && !!rows?.length && <Weights key={city} city={city} />}
    <State rows={rows} error={error || cities.error} empty="No companies yet. Start a lead run on the Runs tab." />
    {!!rows?.length && <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full min-w-[56rem] text-left tabular-nums">
      <thead className="text-sm text-muted"><tr>{["Rank", "Company", "On site", "Canteen", "Contact", "Signals", "Score"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
      <tbody>{rows.map((c) => <Fragment key={c.id}>
        <tr className="border-t border-line align-top">
          <td className="px-4 py-3">{c.rank}</td>
          <td className="px-4 py-3"><button className="cursor-pointer text-left font-semibold underline-offset-4 hover:underline" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>{c.name}</button><span className="block text-sm text-muted">{c.industry}</span></td>
          <td className="px-4 py-3">{words(c.headcount_band ?? "unknown")}</td><td className="px-4 py-3">{c.canteen}</td>
          <td className="max-w-56 px-4 py-3">{c.contact_name ?? "unknown"}<span className="block truncate text-sm text-muted">{c.contact_role}</span></td>
          <td className="px-4 py-3 text-sm">{c.signals.length ? c.signals.map((s) => <span key={s.type + s.detail} className="block">{words(s.type)}</span>) : "none"}</td>
          <td className="px-4 py-3 text-lg font-bold">{Number(c.score)}</td>
        </tr>
        {open === c.id && <tr><td colSpan={7} className="bg-cream px-4 py-5"><div className="grid gap-8 lg:grid-cols-3">
          <section><h2 className="mb-2 font-bold">Why this score</h2><table className="w-full"><tbody>{Object.entries(c.breakdown).sort((a, b) => b[1] - a[1]).map(([k, v]) => <tr key={k}><td className="py-0.5">{words(k)}</td><td className="text-right font-semibold">{v > 0 ? "+" : ""}{v}</td></tr>)}</tbody></table></section>
          <section><h2 className="mb-2 font-bold">Buying signals</h2>{c.signals.map((s) => <p key={s.type + s.detail} className="mb-3">{s.detail}{s.seen_on && <span className="text-muted"> ({s.seen_on})</span>} <Source url={s.url} /></p>)}</section>
          <section><h2 className="mb-2 font-bold">Evidence</h2><p className="mb-3"><Source url={c.website}>{c.website}</Source><br />{c.address ?? "address unknown"}</p>{Object.entries(c.evidence).map(([k, e]) => e?.quote && <p key={k} className="mb-3"><b>{words(k)}</b>: “{e.quote.slice(0, 220)}” <Source url={e.url} /></p>)}<p className="text-muted">{c.headcount_note}</p></section>
        </div></td></tr>}
      </Fragment>)}</tbody></table></div>}
  </>);
}
