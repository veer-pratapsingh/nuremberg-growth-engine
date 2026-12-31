"use client";
import { useState } from "react";
import { angle, cityName, plural, sb, useRows, when, words, type Role, type Run, type Setting } from "@/lib/ops"; import { Intro, State, Tag } from "./ui"; import type { City } from "./city";

const KINDS = { leads: "Find companies", rescore: "Rescore with the current weights", outreach: "Write outreach", creative: "Make one creative", learn: "Plan the next 30 ads", creatives: "Make all 30 creatives again" };
const HELP: Record<Kind, string> = { leads: "Reads company websites, job ads and news, then ranks what it finds. About 2 minutes for 4 companies and 6 for 20. Fewer are saved than read, because agencies and companies without a usable website drop out.", rescore: "Applies the scoring weights again. Takes a few seconds.", outreach: "Writes five steps for each of the best companies. Drafts you approved, rejected or edited stay as they are.", creative: "Makes one ad from your own hook and checks it. About 1 minute.", learn: "Reads the made-up click results and plans which angles to repeat. The plan appears under Creatives.", creatives: "Replaces the current 30 ads." };
type Kind = keyof typeof KINDS; type Choices = { personas: Record<string, string>; angles: string[]; formats: string[] };
/** One sentence per finished run. Every counter stays available below it. */
function result(r: Run): string {
  const c = r.counts;
  if (r.kind === "leads" && c.saved !== undefined) return !c.saved ? "No companies found. Check the spelling of the city or widen the radius" : `${plural(c.saved, "company", "companies")} saved from ${plural(c.read, "website")} read${c.office_moves ? `, ${plural(c.office_moves, "office move")} found` : ""}${c.web_search ? `. Web search ${c.web_search}` : ""}`;
  const p = r.params.persona as string | { label: string } | undefined, who = p ? ` for ${typeof p === "string" ? words(p) : p.label}` : "";
  if (r.kind === "outreach" && c.drafted !== undefined) return `Outreach${who} written to ${plural(c.drafted, "company", "companies")}${c.flagged ? `, ${c.flagged} flagged by the check` : ""}${c.skipped ? `, ${c.skipped} skipped` : ""}`;
  if (r.kind === "creatives" && c.planned !== undefined) return `Next ${c.planned} ads planned from ${c.results_read} results`;
  if (r.kind === "creatives" && c.passed !== undefined) return `${c.passed} passed the check, ${c.rejected} refused${c.hook_changed ? ". The hook was reworded, because yours broke a rule, for example a claim that is not in the approved facts" : ""}`;
  if (r.kind === "rescore" && c.rescored !== undefined) return `${plural(c.rescored, "company", "companies")} scored again`;
  if (r.kind === "inbound" && c.signups !== undefined) return `${plural(c.signups, "sign-up")} checked, ${c.linked} matched to a company website`;
  return show(c);
}
const title = (r: Run) => r.kind === "creatives" ? (r.params.learn ? KINDS.learn : r.params.brief ? KINDS.creative : "Make 30 creatives") : r.kind === "inbound" ? "Look up new sign-ups" : KINDS[r.kind as Kind] ?? r.kind;
function about(r: Run): string {
  const p = r.params as { city?: string; limit?: number; radius_km?: number; brief?: { hook?: string } }; if (p.brief) return p.brief.hook ?? "";
  return r.kind === "creatives" || r.kind === "inbound" ? "" : [cityName(p.city ?? "Nürnberg"), p.limit && (r.kind === "outreach" ? `top ${p.limit}` : `up to ${p.limit} companies`), p.radius_km && `${p.radius_km} km around`].filter(Boolean).join(", ");
}
const goTo = (r: Run) => ["leads", "rescore", "outreach"].includes(r.kind) ? `#${r.kind === "outreach" ? "approvals" : "leads"}/${encodeURIComponent(String(r.params.city ?? "Nürnberg"))}` : r.kind === "creatives" ? "#creatives" : "#calculator";
const show = (p: Record<string, unknown>): string => Object.entries(p).map(([k, v]) => (v && typeof v === "object" ? show(v as Record<string, unknown>) : `${words(k)} ${v}`)).join(", ");
const Pick = ({ label, name, options, first }: { label: string; name: string; options: [string, string][]; first?: string }) => <label className="grid gap-1 text-sm font-medium">{label}<select name={name} defaultValue={first} className="field text-base font-normal">{options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>;

export function Runs({ role, city, names }: City & { role: Role | null }) {
  const { rows, error, reload } = useRows<Run>("runs", () => sb().from("runs").select("*").order("id", { ascending: false }).limit(30)), [kind, setKind] = useState<Kind>("leads"), [reader, setReader] = useState(""), [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null), [busy, setBusy] = useState(false);
  const worker = useRows<{ place: string; awake: boolean }>("worker", async () => { const { data, error } = await sb().from("worker").select("place,beat"); return { error, data: data?.map((w) => ({ place: w.place, awake: Date.now() - +new Date(w.beat) < 90_000 })) }; }).rows?.[0];
  const choices = useRows<Setting>("choices", () => sb().from("settings").select("*").eq("name", "choices")).rows?.[0]?.file_value as Choices | undefined, reviewer = role === "reviewer", canStart = !!role && role !== "viewer";
  async function start(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (kind === "creatives" && !confirm("This replaces all 30 finished ads and takes about 10 minutes. Start?")) return;
    setBusy(true); const f = new FormData(e.currentTarget), p: Record<string, unknown> = {}, text = (k: string) => String(f.get(k) ?? "").trim();
    if (kind === "creative") p.brief = { persona: text("persona"), angle: text("angle"), hook: text("hook"), format: text("format") };
    else if (kind === "learn") p.learn = true;
    else {
      if (kind === "outreach" && reader) p.persona = reader === "new" ? { label: text("p_label"), cares: text("p_cares"), objection: text("p_objection"), tone: text("p_tone") } : reader;
      for (const k of ["city", "radius_km", "limit"]) if (text(k)) p[k] = k === "city" ? text(k) : Number(text(k));
    }
    const { error } = await sb().from("runs").insert({ kind: kind === "creative" || kind === "learn" ? "creatives" : kind, params: p }); setBusy(false); setMsg(error ? { text: `Not started: ${error.message}`, bad: true } : { text: "Started. Follow it in the first row below." }); reload();
  }
  return (<>
    <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3"><Intro title="Runs">{canStart ? "Start a task here and watch it work. Tasks run one after another. Every city is searched again by itself on Mondays at 06:00 UTC." : "What the engine did and is doing. This login cannot start tasks."} Nothing is ever sent to a company.</Intro>{worker && <p className={worker.awake ? "text-muted" : "text-bad"}>{worker.awake ? `Worker is running on ${worker.place}` : "Worker is not running. Requests wait until it is back."}</p>}</div>
    {canStart && <form onSubmit={start} className="mb-8 flex flex-wrap items-end gap-3 rounded-xl bg-white p-5">
      <label className="grid gap-1 text-sm font-medium">Task<select className="field text-base font-normal" value={kind} onChange={(e) => { setKind(e.target.value as Kind); setMsg(null); }}>{Object.entries(KINDS).filter(([k]) => k !== "creatives" || !reviewer).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      {kind === "leads" && <label className="grid gap-1 text-sm font-medium">City<input name="city" className="field text-base font-normal" placeholder="e.g. Fürth" required pattern=".*\S.*" title="Enter a city" maxLength={60} /></label>}
      {(kind === "rescore" || kind === "outreach") && <Pick key={city} label="City" name="city" first={city} options={names.filter((c) => c !== "inbound" || kind === "rescore").map((c) => [c, cityName(c)])} />}
      {kind === "leads" && <label className="grid gap-1 text-sm font-medium">Radius in km<input name="radius_km" type="number" min={0} max={reviewer ? 50 : 100} className="field w-32 text-base font-normal" defaultValue={25} /></label>}
      {(kind === "leads" || kind === "outreach") && <label className="grid gap-1 text-sm font-medium">{kind === "leads" ? "Companies to read" : "Top companies"}<input key={kind} name="limit" type="number" min={1} max={kind === "outreach" ? 10 : reviewer ? 20 : 200} className="field w-36 text-base font-normal" defaultValue={10} /></label>}
      {kind === "outreach" && choices && <><label className="grid gap-1 text-sm font-medium">Written for<select className="field text-base font-normal" value={reader} onChange={(e) => setReader(e.target.value)}><option value="">whoever our contact is</option>{Object.entries(choices.personas).map(([k, v]) => <option key={k} value={k}>{v}</option>)}<option value="new">a new persona</option></select></label>
        {reader === "new" && <div className="grid basis-full gap-3 sm:grid-cols-2">{([["p_label", "Who is it?", "Works council", 40], ["p_cares", "What do they care about?", "fair access for every shift, healthy food", 160], ["p_objection", "What would they object?", "Does this replace our break room?", 160], ["p_tone", "Tone", "factual, respectful", 80]] as const).map(([k, l, eg, max], n) => <label key={k} className="grid gap-1 text-sm font-medium">{l}<input name={k} className="field text-base font-normal" placeholder={`e.g. ${eg}`} required={n < 2} maxLength={max} /></label>)}</div>}</>}
      {kind === "creative" && choices && <><Pick label="For" name="persona" options={Object.entries(choices.personas)} /><Pick label="Angle" name="angle" options={choices.angles.map((a) => [a, angle(a)])} /><Pick label="Format" name="format" options={choices.formats.map((x) => [x, x])} />
        <label className="grid min-w-72 grow gap-1 text-sm font-medium">Hook in German<input name="hook" className="field text-base font-normal" required maxLength={120} placeholder="Freitag, 12 Uhr. Kantine zu." /></label></>}
      <button className="btn" disabled={busy}>Start</button><p className="max-w-3xl basis-full text-muted">{HELP[kind]}{reviewer && " This login can start 10 runs and 5 test calls a day."}</p>{msg && <p role={msg.bad ? "alert" : "status"} className={`basis-full font-medium ${msg.bad ? "text-bad" : ""}`}>{msg.text}</p>}</form>}
    <State rows={rows} error={error} empty="Nothing has run yet." />
    {!!rows?.length && <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left max-md:min-w-[44rem] tabular-nums"><thead className="text-sm text-muted"><tr>{["Run", "Task", "Status", "Result", "Model cost", "Started"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-line align-top"><td className="px-4 py-3">{r.id}</td><td className="max-w-xs px-4 py-3">{title(r)}<span className="block text-sm text-muted">{about(r)}</span></td><td className="px-4 py-3"><Tag>{r.status}</Tag></td>
        <td className="max-w-md px-4 py-3 text-sm">{r.status === "done" ? <>{result(r)}. {r.counts.saved !== 0 && <a className="underline underline-offset-4" href={goTo(r)}>Open</a>}<details className="mt-1 text-muted"><summary className="cursor-pointer">All counts</summary>{show(r.counts)}</details></> : r.status === "failed" ? r.errors.at(-1)?.error.replace(/^\w+\((["'])([\s\S]*)\1\)$/, "$2").slice(0, 200) : r.status === "requested" ? rows.some((x) => x.status === "running") ? "In the queue. Starts when the running task is done." : "Starts in a few seconds." : r.progress ?? "working"}{r.status === "done" && r.errors.length > 0 && <span className="block text-bad">{plural(r.errors.length, "company", "companies")} skipped after an error</span>}</td>
        <td className="px-4 py-3">${Number(r.llm_usd).toFixed(2)}</td><td className="whitespace-nowrap px-4 py-3">{when(r.started_at ?? r.created_at)}</td></tr>)}</tbody></table></div>}
  </>);
}
