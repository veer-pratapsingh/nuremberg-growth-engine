"use client";
import { Fragment, useState } from "react";
import { plural, saveCsv, sb, useRows, words, type Company, type Setting } from "@/lib/ops"; import { Intro, Source, State, Tag } from "./ui"; import { Weights } from "./weights"; import { CityPick, type City } from "./city";

const table = (rows: Company[]) => rows.map((c) => ({ rank: c.rank, company: c.name, score: Number(c.score), why: Object.entries(c.breakdown).map(([k, v]) => `${words(k)} ${v}`).join(", "), website: c.website, address: c.address, delivery_area: zip(c) ?? "", industry: c.industry, on_site: c.headcount_band, on_site_note: c.headcount_note, canteen: c.canteen, contact: c.contact_name, contact_role: c.contact_role, contact_source: c.contact_source, signals: c.signals.map((s) => `${s.detail}${s.seen_on ? ` (${s.seen_on})` : ""}`).join(" | "), signal_sources: c.signals.map((s) => s.url).filter(Boolean).join(" | "), evidence: Object.entries(c.evidence).filter(([, e]) => e?.quote).map(([k, e]) => `${words(k)}: ${e.quote} [${e.url}]`).join(" | ") }));
/** What the points were given for. */
const reason = (c: Company, k: string) => ({ headcount: words(c.headcount_band ?? "unknown"), canteen: c.canteen, industry: c.industry, onsite_share: words(c.onsite_share ?? "unknown"), decision_maker: c.contact_role } as Record<string, string | null>)[k] ?? c.signals.find((s) => s.type === k)?.detail;
const COLS = [["Rank", ""], ["Company", ""], ["On site", "max-md:hidden"], ["Canteen", "max-lg:hidden"], ["Contact", "max-lg:hidden"], ["Buying signals", "max-md:hidden"], ["Score", "text-right"]], cell = "px-4 py-3 max-md:px-2";

const zip = (c: Company) => c.address?.match(/\b\d{5}\b/)?.[0];
/** Postcodes with three or more companies: close enough for one delivery tour. */
const tours = (rows: Company[]) => Object.entries(rows.reduce<Record<string, number>>((n, c) => { const z = zip(c); return z ? { ...n, [z]: (n[z] ?? 0) + 1 } : n; }, {})).filter(([, n]) => n > 2).sort((a, b) => b[1] - a[1]);

export function Leads({ canDecide, city, names, pick }: City & { canDecide: boolean }) {
  const [open, setOpen] = useState<number | null>(null), [find, setFind] = useState(""), [zone, setZone] = useState("");
  const { rows, error } = useRows<Company>(`leads-${city}`, () => sb().from("companies").select("*,signals(type,detail,quote,url,seen_on)").eq("city", city).order("rank"));
  const scoring = useRows<Setting>("scoring", () => sb().from("settings").select("*").eq("name", "scoring")), s = scoring.rows?.[0], weight = { ...(s?.file_value as object), ...(s?.value as object) } as { qualify_min_score?: number }, bar = weight.qualify_min_score ?? Infinity;
  const need = find.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), areas = tours(rows ?? []), area = areas.some(([z]) => z === zone) ? zone : "", show = rows?.filter((c) => (!area || zip(c) === area) && (!need || ` ${[c.name, c.industry, c.contact_name, c.contact_role, ...c.signals.map((x) => x.detail)].join(" ").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")}`.includes(` ${need}`))) ?? [], first = (c: Company) => Number(c.score) >= bar && c.canteen !== "yes", hot = rows?.filter(first).length;
  return (<>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><Intro title={!rows?.length ? "Companies" : city === "inbound" ? `${plural(rows.length, "company", "companies")} from the calculator` : `${need || area ? `${show.length} of ` : ""}${plural(rows.length, "company", "companies")} in ${city}`}>Ranked by fit and buying signals.{!!hot && ` ${hot} ${hot === 1 ? "reaches" : "reach"} ${bar} points or more without a known canteen: call ${hot === 1 ? "this one" : "these"} first.`} Open a company to see every point and its source.</Intro>
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" aria-label="Find a company" placeholder="Name, industry, contact, signal" className="field w-64! max-sm:w-full!" value={find} onChange={(e) => setFind(e.target.value)} />
        <CityPick {...{ city, names, pick }} />
        {!!show.length && <button className="btn btn-small btn-quiet" onClick={() => saveCsv(`companies_${city}.csv`, table(show))}>Download as table</button>}</div></div>
    {canDecide && !!rows?.length && s && <Weights names={names} s={s} reload={scoring.reload} />}
    <State rows={rows} error={error} empty="No companies here yet. Start “Find companies” on the Runs tab." />
    {!!areas.length && <div className="mb-5 flex flex-wrap items-center gap-2"><span className="mr-1 text-muted">Close enough for one delivery tour:</span>{areas.map(([z, n]) => <button key={z} className="btn btn-small btn-quiet aria-pressed:bg-brand aria-pressed:text-cream" aria-pressed={area === z} onClick={() => setZone(area === z ? "" : z)}>{z}, {n} companies</button>)}</div>}
    {!!rows?.length && !show.length && <p className="rounded-xl bg-white p-6 text-muted">Nothing matches “{find}”.</p>}
    {!!show.length && <div className="overflow-clip rounded-xl bg-white"><table className="w-full text-left tabular-nums">
      <thead className="sticky top-[4.25rem] z-10 bg-white text-sm text-muted shadow-[0_1px_0_var(--color-line)]"><tr>{COLS.map(([h, c]) => <th key={h} scope="col" className={`${cell} font-medium ${c}`}>{h}</th>)}</tr></thead>
      <tbody>{show.map((c) => <Fragment key={c.id}>
        <tr className="border-t border-line align-top">
          <td className={cell}>{c.rank}</td>
          <td className={cell}><button className="cursor-pointer text-left font-semibold underline decoration-muted/50 underline-offset-4 hover:decoration-current" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>{c.name}</button><span className="block text-sm text-muted">{c.industry}</span></td>
          <td className={`${cell} whitespace-nowrap max-md:hidden`}>{words(c.headcount_band ?? "unknown")}</td><td className={`${cell} max-lg:hidden`}>{c.canteen}</td>
          <td className={`${cell} max-w-56 max-lg:hidden`}>{c.contact_name ?? "unknown"}<span className="block truncate text-sm text-muted">{c.contact_role}</span></td>
          <td className={`${cell} max-w-72 text-sm max-md:hidden`}>{c.signals.length ? c.signals.map((x) => <span key={x.type + x.detail} className="block truncate" title={x.detail}>{x.detail}</span>) : "none"}</td>
          <td className={`${cell} text-right`}><b className="block text-lg">{Number(c.score)}</b>{first(c) && <Tag label="call first">approved</Tag>}</td>
        </tr>
        {open === c.id && <tr><td colSpan={7} className="bg-cream px-4 py-5"><div className="grid gap-8 lg:grid-cols-3">
          <section><h2 className="mb-2 font-semibold">Why {Number(c.score)} points</h2><table className="w-full"><tbody>{Object.entries(c.breakdown).sort((a, b) => b[1] - a[1]).map(([k, v]) => <tr key={k} className="align-top"><td className="py-1 pr-4">{words(k)}<span className="block text-sm text-muted">{reason(c, k)}</span></td><td className="py-1 text-right font-semibold">{v > 0 ? "+" : ""}{v}</td></tr>)}</tbody></table></section>
          <section><h2 className="mb-2 font-semibold">Buying signals</h2>{c.signals.length ? c.signals.map((x) => <p key={x.type + x.detail} className="mb-3">{x.detail}{x.seen_on && <span className="text-muted"> ({x.seen_on})</span>} <Source url={x.url} /></p>) : <p className="text-muted">None found.</p>}
            <h2 className="mb-2 mt-6 font-semibold">Contact</h2><p>{c.contact_name ?? "No named contact found"}{c.contact_role && `, ${c.contact_role}`} <Source url={c.contact_source} /></p></section>
          <section className="min-w-0 wrap-anywhere"><h2 className="mb-2 font-semibold">Evidence</h2><p className="mb-3"><Source url={c.website}>{c.website}</Source><br />{c.address ?? "address unknown"}</p>{Object.entries(c.evidence).map(([k, e]) => e?.quote && <p key={k} className="mb-3"><b>{words(k)}</b>: “{e.quote.slice(0, 220)}” <Source url={e.url} /></p>)}<p className="text-muted">{c.headcount_note}</p>{c.checked_on && <p className="mt-3 font-medium">Facts compared with the sources on {c.checked_on}</p>}</section>
        </div></td></tr>}
      </Fragment>)}</tbody></table></div>}
  </>);
}
