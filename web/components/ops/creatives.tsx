"use client";
import { useState } from "react";
import { sb, useRows, words, type Creative } from "@/lib/ops"; import { State, Tag } from "./ui";

export function Creatives() {
  const { rows, error } = useRows<Creative>("creatives", () => sb().from("creatives").select("*").order("id")), live = (c: Creative) => Number(c.id.startsWith("live_")), [format, setFormat] = useState("all"), formats = ["all", ...new Set((rows ?? []).map((r) => r.format))], show = rows?.filter((r) => format === "all" || r.format === format).sort((a, b) => live(b) - live(a));     // made by hand comes first
  return (<>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><h1 className="text-2xl font-bold">{rows?.length ? `${rows.filter((r) => r.status === "passed").length} creatives passed the check` : "Creatives"}</h1>
      <label className="flex items-center gap-2">Format<select className="field w-auto" value={format} onChange={(e) => setFormat(e.target.value)}>{formats.map((f) => <option key={f}>{f}</option>)}</select></label></div>
    <State rows={rows} error={error} empty="No creatives yet. Start a creative run on the Runs tab." />
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-6">{show?.map((c) => <li key={c.id}>
      <div className="flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl bg-white">{!c.url ? <span className="text-muted">no file</span> : c.url.endsWith(".mp4") ? <video src={c.url} poster={c.url.replace(/\.mp4$/, ".png")} controls preload="metadata" className="max-h-full max-w-full" /> /* eslint-disable-next-line @next/next/no-img-element */ : <img src={c.url} alt={c.hook} loading="lazy" className="max-h-full max-w-full" />}</div>
      <p className="mt-3 font-semibold">{c.hook}</p><p className="text-sm text-muted">{words(c.angle)}, for {words(c.persona)}</p><div className="mt-1 flex gap-2"><Tag>{c.status}</Tag><Tag>{c.format}</Tag></div>{c.reason && <p className="mt-2 text-sm text-bad">{c.reason}</p>}</li>)}</ul>
  </>);
}
