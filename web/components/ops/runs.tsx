"use client";
import { useState } from "react";
import { sb, useRows, when, words, type Role, type Run, type Setting } from "@/lib/ops"; import { State, Tag } from "./ui";

const KINDS = { leads: "Find companies", rescore: "Rescore with the current weights", outreach: "Write outreach", creative: "Make one creative", creatives: "Make all 30 creatives again" };
type Kind = keyof typeof KINDS; type Choices = { personas: Record<string, string>; angles: string[]; formats: string[] };
const show = (p: Record<string, unknown>): string => Object.entries(p).map(([k, v]) => (v && typeof v === "object" ? show(v as Record<string, unknown>) : `${words(k)} ${v}`)).join(", ");
const Pick = ({ label, name, options }: { label: string; name: string; options: [string, string][] }) => <label className="grid gap-1 text-sm font-medium">{label}<select name={name} className="field text-base font-normal">{options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>;

export function Runs({ role }: { role: Role | null }) {
  const { rows, error, reload } = useRows<Run>("runs", () => sb().from("runs").select("*").order("id", { ascending: false }).limit(30)), [kind, setKind] = useState<Kind>("leads"), [msg, setMsg] = useState("");
  const worker = useRows<{ place: string; awake: boolean }>("worker", async () => { const { data, error } = await sb().from("worker").select("place,beat"); return { error, data: data?.map((w) => ({ place: w.place, awake: Date.now() - +new Date(w.beat) < 90_000 })) }; }).rows?.[0];
  const choices = useRows<Setting>("choices", () => sb().from("settings").select("*").eq("name", "choices")).rows?.[0]?.file_value as Choices | undefined, reviewer = role === "reviewer", canStart = !!role && role !== "viewer";
  async function start(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget), p: Record<string, unknown> = {}, text = (k: string) => String(f.get(k) ?? "").trim();
    if (kind === "creative") p.brief = { persona: text("persona"), angle: text("angle"), hook: text("hook"), format: text("format") };
    else for (const k of ["city", "radius_km", "limit"]) if (text(k)) p[k] = k === "city" ? text(k) : Number(text(k));
    const { error } = await sb().from("runs").insert({ kind: kind === "creative" ? "creatives" : kind, params: p }); setMsg(error?.message ?? kind === "leads" ? "Requested. This takes about 2 minutes for 4 companies and 6 for 20. The city then appears under Leads." : "Requested. The worker picks it up within seconds."); reload();
  }
  return (<>
    <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3"><h1 className="text-2xl font-bold">Runs</h1>{worker && <p className={worker.awake ? "text-muted" : "text-bad"}>{worker.awake ? `Worker is running on ${worker.place}` : "Worker is not running. Requests wait until it is back."}</p>}</div>
    {canStart && <form onSubmit={start} className="mb-8 flex flex-wrap items-end gap-3 rounded-xl bg-white p-5">
      <label className="grid gap-1 text-sm font-medium">Task<select className="field text-base font-normal" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{Object.entries(KINDS).filter(([k]) => k !== "creatives" || !reviewer).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      {kind !== "creatives" && kind !== "creative" && <label className="grid gap-1 text-sm font-medium">City<input name="city" className="field text-base font-normal" defaultValue="Nürnberg" required maxLength={60} /></label>}
      {kind === "leads" && <label className="grid gap-1 text-sm font-medium">Radius in km<input name="radius_km" type="number" min={0} max={reviewer ? 50 : 100} className="field w-32 text-base font-normal" defaultValue={25} /></label>}
      {(kind === "leads" || kind === "outreach") && <label className="grid gap-1 text-sm font-medium">{kind === "leads" ? "Companies to read" : "Top companies"}<input key={kind} name="limit" type="number" min={1} max={kind === "outreach" ? 10 : reviewer ? 20 : 200} className="field w-36 text-base font-normal" defaultValue={10} /></label>}
      {kind === "creative" && choices && <><Pick label="For" name="persona" options={Object.entries(choices.personas)} /><Pick label="Angle" name="angle" options={choices.angles.map((a) => [a, words(a)])} /><Pick label="Format" name="format" options={choices.formats.map((x) => [x, x])} />
        <label className="grid min-w-72 grow gap-1 text-sm font-medium">Hook in German<input name="hook" className="field text-base font-normal" required maxLength={120} placeholder="Freitag, 12 Uhr. Kantine zu." /></label></>}
      <button className="btn">Start</button><p role="status" className="basis-full text-muted">{msg || (reviewer ? "This login can start 10 runs and 5 simulated calls a day. Nothing is ever sent to a company." : "")}</p></form>}
    <State rows={rows} error={error} empty="Nothing has run yet." />
    {!!rows?.length && <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full min-w-[52rem] text-left tabular-nums"><thead className="text-sm text-muted"><tr>{["Run", "Task", "Status", "Result", "Model cost", "Started"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-line align-top"><td className="px-4 py-3">{r.id}</td><td className="max-w-xs px-4 py-3">{r.kind}<span className="block text-sm text-muted">{show(r.params)}</span></td><td className="px-4 py-3"><Tag>{r.status}</Tag></td>
        <td className="max-w-md px-4 py-3 text-sm">{r.status === "done" ? Object.entries(r.counts).map(([k, v]) => `${words(k)} ${v}`).join(", ") : r.status === "failed" ? r.errors.at(-1)?.error.slice(0, 200) : r.progress ?? "waiting for the worker"}{r.status === "done" && r.errors.length > 0 && <span className="block text-bad">{r.errors.length} companies skipped after an error</span>}</td>
        <td className="px-4 py-3">${Number(r.llm_usd).toFixed(2)}</td><td className="whitespace-nowrap px-4 py-3">{when(r.started_at ?? r.created_at)}</td></tr>)}</tbody></table></div>}
  </>);
}
