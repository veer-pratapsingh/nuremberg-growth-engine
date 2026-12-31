"use client";
import { useState } from "react";
import { sb, useRows, when, words, type Run } from "@/lib/ops"; import { State, Tag } from "./ui";

const KINDS = { leads: "Find companies", rescore: "Rescore with new weights", outreach: "Write outreach", creatives: "Make creatives" };
export function Runs({ canDecide }: { canDecide: boolean }) {
  const { rows, error, reload } = useRows<Run>("runs", () => sb().from("runs").select("*").order("id", { ascending: false }).limit(30)), [kind, setKind] = useState<keyof typeof KINDS>("leads"), [msg, setMsg] = useState("");
  async function start(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget), p: Record<string, string | number> = {};
    for (const k of ["city", "radius_km", "limit"]) { const v = String(f.get(k) ?? "").trim(); if (v) p[k] = k === "city" ? v : Number(v); }
    const { error } = await sb().from("runs").insert({ kind, params: p }); setMsg(error?.message ?? "Requested. The worker picks it up within seconds."); reload();
  }
  return (<>
    <h1 className="mb-5 text-2xl font-bold">Runs</h1>
    {canDecide && <form onSubmit={start} className="mb-8 flex flex-wrap items-end gap-3 rounded-xl bg-white p-5">
      <label className="grid gap-1 text-sm font-medium">Task<select className="field text-base font-normal" value={kind} onChange={(e) => setKind(e.target.value as keyof typeof KINDS)}>{Object.entries(KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      {kind !== "creatives" && <label className="grid gap-1 text-sm font-medium">City<input name="city" className="field text-base font-normal" defaultValue="Nürnberg" required maxLength={60} /></label>}
      {kind === "leads" && <label className="grid gap-1 text-sm font-medium">Radius in km<input name="radius_km" type="number" min={0} max={100} className="field w-32 text-base font-normal" defaultValue={25} /></label>}
      {(kind === "leads" || kind === "outreach") && <label className="grid gap-1 text-sm font-medium">{kind === "leads" ? "Companies to read" : "Top companies"}<input key={kind} name="limit" type="number" min={1} max={kind === "leads" ? 200 : 25} className="field w-36 text-base font-normal" defaultValue={kind === "leads" ? 20 : 10} /></label>}
      <button className="btn">Start</button><p role="status" className="basis-full text-muted">{msg}</p></form>}
    <State rows={rows} error={error} empty="Nothing has run yet." />
    {!!rows?.length && <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full min-w-[52rem] text-left tabular-nums"><thead className="text-sm text-muted"><tr>{["Run", "Task", "Status", "Result", "Model cost", "Started"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-line align-top"><td className="px-4 py-3">{r.id}</td><td className="px-4 py-3">{r.kind}<span className="block text-sm text-muted">{Object.entries(r.params).map(([k, v]) => `${words(k)} ${v}`).join(", ")}</span></td><td className="px-4 py-3"><Tag>{r.status}</Tag></td>
        <td className="max-w-md px-4 py-3 text-sm">{r.status === "done" ? Object.entries(r.counts).map(([k, v]) => `${words(k)} ${v}`).join(", ") : r.status === "failed" ? r.errors.at(-1)?.error.slice(0, 200) : r.progress ?? "waiting for the worker"}{r.status === "done" && r.errors.length > 0 && <span className="block text-bad">{r.errors.length} companies skipped after an error</span>}</td>
        <td className="px-4 py-3">${Number(r.llm_usd).toFixed(2)}</td><td className="whitespace-nowrap px-4 py-3">{when(r.started_at ?? r.created_at)}</td></tr>)}</tbody></table></div>}
  </>);
}
