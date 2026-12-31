"use client";
import { useState } from "react";
import { angle, sb, useRows, words, type Creative, type Setting } from "@/lib/ops"; import { Intro, State, Tag } from "./ui";

type Plan = { angle: string; why: string; rate: number; n: number }[];

export function Creatives() {
  const { rows, error } = useRows<Creative>("creatives", () => sb().from("creatives").select("*").order("id")), live = (c: Creative) => Number(c.id.startsWith("live_")), [format, setFormat] = useState("all"), formats = ["all", ...new Set((rows ?? []).map((r) => r.format))], show = rows?.filter((r) => format === "all" || r.format === format).sort((a, b) => live(b) - live(a) || a.status.localeCompare(b.status)), refused = rows?.filter((r) => r.status === "rejected").length;     // made by hand first, refused last
  const plan = useRows<Setting>("plan", () => sb().from("settings").select("*").eq("name", "next_batch")).rows?.[0]?.file_value as Plan | undefined;
  return (<>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><Intro title={rows?.length ? `${rows.filter((r) => r.status === "passed").length} ads passed the check${refused ? `, ${refused} refused` : ""}` : "Creatives"}>Every ad is checked for invented customers, wrong numbers and unreadable text. Click one to see it full size. Swipe carousels sideways.</Intro>
      <label className="flex items-center gap-2">Format<select className="field w-auto" value={format} onChange={(e) => setFormat(e.target.value)}>{formats.map((f) => <option key={f}>{f}</option>)}</select></label></div>
    <State rows={rows} error={error} empty="No creatives yet. Start a creative run on the Runs tab." />
    {plan && <details className="mb-6 rounded-xl bg-white"><summary className="cursor-pointer px-5 py-4 font-semibold">What the results say about the next 30 ads</summary><div className="border-t border-line p-5">
      <p className="mb-3 max-w-2xl text-muted">60% go to the best angles, 30% to the runners-up and 10% to new ideas. The click numbers are made up for this demo, because no ad has run yet. “Plan the next 30 ads” on the Runs tab works this out again.</p>
      <table className="w-full max-w-2xl text-left tabular-nums"><thead className="text-sm text-muted"><tr>{["Angle", "Why", "Click rate", "Ads"].map((h, n) => <th key={h} scope="col" className={`py-2 font-medium ${n > 1 ? "text-right" : ""}`}>{h}</th>)}</tr></thead><tbody>{plan.map((p) => <tr key={p.angle} className="border-t border-line"><td className="py-2">{angle(p.angle)}</td><td>{p.why}</td><td className="text-right">{p.rate ? `${p.rate}%` : "new"}</td><td className="text-right font-semibold">{p.n}</td></tr>)}</tbody></table></div></details>}
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-6">{show?.map((c) => <li key={c.id}>
      <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl bg-white">{!c.url ? <span className="text-muted">no file</span> : c.url.endsWith(".mp4") ? <video src={c.url} poster={c.url.replace(/\.mp4$/, ".png")} controls preload="metadata" className="max-h-full max-w-full" /> /* eslint-disable-next-line @next/next/no-img-element */ : <a href={c.url} target="_blank" rel="noreferrer" className={c.format === "carousel" ? "h-full overflow-x-auto" : "contents"}><img src={c.url} alt={c.hook} loading="lazy" className={c.format === "carousel" ? "h-full max-w-none" : "max-h-full max-w-full"} /></a>}</div>
      <p className="mt-3 font-semibold">{c.hook}</p><p className="text-sm text-muted">{angle(c.angle)}, for {words(c.persona)}</p><div className="mt-1 flex gap-2"><Tag>{c.format}</Tag>{c.status !== "passed" && <Tag label="refused">{c.status}</Tag>}{!!c.results?.impressions && <span className="text-sm text-muted">{(100 * c.results.clicks / c.results.impressions).toFixed(1)}% clicks (made up)</span>}</div>{c.reason && <p className="mt-2 text-sm text-bad">{c.reason}</p>}</li>)}</ul>
  </>);
}
