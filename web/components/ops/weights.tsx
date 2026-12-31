"use client";
import { useState } from "react";
import { sb, useRows, words, type Setting } from "@/lib/ops";

type Tree = { [k: string]: number | Tree };
const flat = (t: Tree, at: string[] = []): [string, number][] => Object.entries(t).flatMap(([k, v]) => (typeof v === "number" ? [[[...at, k].join("/"), v] as [string, number]] : flat(v, [...at, k])));
const TITLE: Record<string, string> = { "fit/headcount": "People on site", "fit/canteen": "Canteen", "fit/industry": "Industry", "fit/onsite_share": "On-site work", "fit/decision_maker": "Named contact", "signals/hiring_volume": "Vacancies on site", signals: "Buying signals", "": "Rules" };
const NAME: Record<string, string> = { yes: "has a canteen", no: "no canteen", unknown_over_1000: "unknown, over 1000 people", stale_after_days: "days until a signal counts half", qualify_min_score: "score that means call first" };
const BANDS = ["under_50", "50-99", "100-249", "250-1000", "over_1000", "unknown"];

/** Changes the weights and rescores one city. The worker ignores anything that is not a known weight. */
export function Weights({ city }: { city: string }) {
  const { rows, reload } = useRows<Setting>("scoring", () => sb().from("settings").select("*").eq("name", "scoring")), [msg, setMsg] = useState(""), s = rows?.[0]; if (!s) return null;
  const base = flat(s.file_value as Tree), own = new Map(flat((s.value ?? {}) as Tree)), groups = new Map<string, [string, number][]>();
  for (const [k, v] of base) { const g = k.split("/").slice(0, -1).join("/"); groups.set(g, [...(groups.get(g) ?? []), [k, v]]); }
  async function save(value: Tree | null) {
    const a = await sb().from("settings").update({ value }, { count: "exact" }).eq("name", "scoring"); if (a.error || !a.count) return setMsg(a.error?.message ?? "Not saved: your role cannot change weights.");
    const b = await sb().from("runs").insert({ kind: "rescore", params: { city } }); setMsg(b.error ? `Weights saved, but the rescore did not start: ${b.error.message}` : `Saved. ${city} is being rescored, the table follows in a few seconds.`); reload();
  }
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const out: Tree = {};
    for (const [k, v] of new FormData(e.currentTarget)) { const p = k.split("/"); let t = out; for (const x of p.slice(0, -1)) t = (t[x] ??= {}) as Tree; t[p.at(-1)!] = Number(v); }
    save(out);
  }
  return (<details className="mb-5 rounded-xl bg-white"><summary className="cursor-pointer px-5 py-4 font-semibold">Change the scoring{s.value ? " (weights were changed)" : ""}</summary>
    <form key={JSON.stringify(s.value)} onSubmit={submit} className="border-t border-line p-5">
      <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">{[...groups].map(([g, list]) => <fieldset key={g} className="min-w-0"><legend className="mb-2 font-bold">{TITLE[g] ?? words(g)}</legend>
        {list.map(([k, v]) => [k.split("/").at(-1)!, k, v] as const).sort((a, b) => BANDS.indexOf(a[0]) - BANDS.indexOf(b[0]) || b[2] - a[2]).map(([n, k, v]) => <label key={k} className="flex items-center justify-between gap-3 py-1">{g === "signals/hiring_volume" ? `${n} or more` : NAME[n] ?? words(n)}<input name={k} type="number" step="any" min={g ? -100 : 0} max={g ? 100 : 1000} required defaultValue={own.get(k) ?? v} className="field w-24 shrink-0 text-right tabular-nums" /></label>)}</fieldset>)}</div>
      <div className="mt-6 flex flex-wrap items-center gap-3"><button className="btn">Save and rescore {city}</button>{!!s.value && <button type="button" className="btn btn-quiet" onClick={() => save(null)}>Back to standard weights</button>}<p role="status" className="basis-full text-muted">{msg}</p></div>
    </form></details>);
}
