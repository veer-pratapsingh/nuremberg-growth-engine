"use client";
import { ConversationProvider, useConversationControls, useConversationStatus } from "@elevenlabs/react";
import { useRef, useState } from "react";
import { euro, post, recording, sb, useRows, when, words, type Deal } from "@/lib/ops"; import { Intro, State, Tag } from "./ui"; import { CityPick, NoOutreach, useTown, type City } from "./city";

const ORIGIN: Record<string, string> = { outbound: "from our list", inbound: "from the calculator" };

export function Pipeline({ canDecide, canEdit, at, ...where }: City & { canDecide: boolean; canEdit: boolean; at: string }) {
  const { rows: all, error, reload } = useRows<Deal>("pipeline", () => sb().from("pipeline").select("*,calls(*),inbound(name,email,headcount,followup_status,result),companies(city,rank,score,contact_name,contact_role,signals(detail))").order("updated_at", { ascending: false }).order("id")), [open, setOpen] = useState(Number(at)), rows = all?.filter((d) => d.inbound || d.companies?.city === where.city), deal = rows?.find((r) => r.id === open);
  useTown(all?.find((d) => d.id === Number(at))?.companies?.city, where.pick);
  return (<ConversationProvider>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><Intro title="Pipeline and calls">{where.city && where.city !== "inbound" ? `Companies in ${where.city} with outreach, and everyone` : "Everyone"} who used the calculator. Latest change first. Pick one to see its details{canDecide && " or to test the voice agent"}.</Intro><CityPick {...where} /></div>
    <State rows={all} error={error} empty="No leads in the pipeline yet. They arrive from outreach drafts and from the calculator." />
    {rows && where.city && where.city !== "inbound" && !rows.some((d) => d.companies?.city === where.city) && <div className="mb-6"><NoOutreach key={where.city} city={where.city} canDecide={canDecide} /></div>}
    {!!rows?.length && <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full text-left"><thead className="text-sm text-muted"><tr>{["Lead", "Status", "Next step", "Due"].map((h, n) => <th key={h} scope="col" className={`px-4 py-3 font-medium ${n > 1 ? "max-md:hidden" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((d) => <tr key={d.id} className={`border-t border-line align-top ${d.id === open ? "bg-cream" : ""}`}><td className="px-4 py-3"><button className="cursor-pointer text-left font-semibold wrap-anywhere underline decoration-muted/50 underline-offset-4 hover:decoration-current" aria-pressed={d.id === open} onClick={() => { setOpen(d.id); if (innerWidth < 1024) requestAnimationFrame(() => document.getElementById("deal")?.scrollIntoView()); }}>{d.name}</button><span className="block text-sm text-muted">{d.inbound && d.origin === "outbound" ? "from our list, answered the letter" : ORIGIN[d.origin] ?? d.origin}{d.inbound && `, follow-up mail ${d.inbound.followup_status}`}</span></td><td className="px-4 py-3"><Tag>{d.status}</Tag></td><td className="px-4 py-3 max-md:hidden"><Next d={d} /></td><td className="whitespace-nowrap px-4 py-3 tabular-nums max-md:hidden">{due(d)}</td></tr>)}</tbody></table></div>
      {deal ? <section id="deal" key={deal.id} aria-label={deal.name} className="scroll-mt-4 rounded-xl bg-white p-5"><h2 className="text-xl font-semibold wrap-anywhere">{deal.name}</h2><Facts d={deal} />{canEdit && <Edit d={deal} reload={reload} />}{canDecide && <Voice deal={deal} reload={reload} />}
        {[...deal.calls].sort((a, b) => b.id - a.id).map((c) => <article key={c.id} className="mt-5 border-t border-line pt-4"><p className="font-semibold">{c.outcome ?? c.call_status} <span className="font-normal text-muted">({when(c.created_at)}, {c.duration_secs} s, simulated)</span></p><p className="mt-2">{c.summary}</p>
          {c.objections.some((o) => o !== "other") && <p className="mt-2"><b>Objections:</b> {c.objections.filter((o) => o !== "other").join("; ")}</p>}{!!c.open_questions.length && <p className="mt-2"><b>Open questions:</b> {c.open_questions.join("; ")}</p>}
          <dl className="mt-2">{Object.entries(c.fields).filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex gap-2"><dt className="text-muted">{words(k)}</dt><dd>{v}</dd></div>)}</dl>
          {c.fields.recording_consent === "yes" && <Play call={c.id} />}{!c.transcript.length ? <p className="mt-3 text-muted">No transcript: nothing was said, or the recording was not allowed.</p> : <details className="mt-3"><summary className="cursor-pointer font-medium">Transcript</summary>{c.transcript.map((t, i) => <p key={i} className="mt-2"><b>{t.role === "agent" ? "Agent" : "Prospect"}:</b> {t.text}</p>)}</details>}</article>)}
        {!deal.calls.length && <p className="mt-4 text-muted">No calls yet.</p>}</section> : <p className="rounded-xl bg-white p-5 text-muted">Pick a lead to see who it is, what was said and what comes next.</p>}
    </div>}
  </ConversationProvider>);
}

const due = (d: Deal) => (d.booked_slot ? when(d.booked_slot) : d.due_on && new Date(d.due_on).toLocaleDateString("en-GB", { day: "numeric", month: "short" }));
const Next = ({ d }: { d: Deal }) => d.status === "drafts ready" && d.company_id ? <a className="underline underline-offset-4" href={`#approvals/${d.company_id}`}>{d.next_step}</a> : <>{d.next_step}</>;
function Play({ call }: { call: number }) {
  const [url, setUrl] = useState(""), [msg, setMsg] = useState("");
  return url ? <audio src={url} controls className="mt-3 w-full" /> : <p className="mt-3"><button className="btn btn-small btn-quiet" disabled={msg === "Loading."} onClick={async () => { setMsg("Loading."); try { setUrl(await recording(call)); setMsg(""); } catch (e) { setMsg((e as Error).message); } }}>Listen to the recording</button> <span role="status" className="text-muted">{msg}</span></p>;
}
/** What a person knows better than the engine. */
function Edit({ d, reload }: { d: Deal; reload: () => void }) {
  const [msg, setMsg] = useState(""), closed = d.status === "closed: do not contact";
  const write = async (v: object, ok: string) => { const { error, count } = await sb().from("pipeline").update(v, { count: "exact" }).eq("id", d.id); setMsg(error?.message ?? (count ? ok : "Not saved: your role cannot change leads.")); reload(); return !error && !!count; };
  async function block() {
    if (!confirm(`Never contact ${d.name} again? Its approved texts can then no longer be released. This cannot be undone here.`)) return;
    const { error } = await sb().from("suppression").insert({ company_id: d.company_id, email: d.inbound?.email ?? null, reason: "blocked by the team" });
    if (error) setMsg(error.message); else await write({ status: "closed: do not contact", next_step: "Do not contact", due_on: null }, "On the block list.");
  }
  return <details className="mt-4"><summary className="cursor-pointer font-medium">Change next step or block</summary>
    <form key={d.updated_at} className="mt-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void write({ next_step: String(f.get("next_step")).trim(), due_on: f.get("due_on") || null }, "Saved."); }}>
      <label className="grid gap-1 text-sm font-medium">Next step<input name="next_step" className="field text-base font-normal" defaultValue={d.next_step ?? ""} required maxLength={200} /></label>
      <label className="grid gap-1 text-sm font-medium">Due<input name="due_on" type="date" className="field text-base font-normal" defaultValue={d.due_on ?? ""} /></label>
      <div className="flex flex-wrap gap-2"><button className="btn btn-small">Save</button>{!closed && <button type="button" className="btn btn-small btn-quiet" onClick={block}>Never contact again</button>}</div></form><p role="status" className="mt-2 min-h-6 text-muted">{msg}</p></details>;
}
function Facts({ d }: { d: Deal }) {
  const c = d.companies, i = d.inbound, rows: [string, React.ReactNode][] = [["Status", <Tag key="s">{d.status}</Tag>], ["Next step", <Next key="n" d={d} />]]; if (due(d)) rows.push([d.booked_slot ? "Booked for" : "Due", due(d)]);
  if (i) rows.push(["Signed up", i.name], ["Email", i.email], ["Calculated", `${euro(i.result.total)} a month for ${i.headcount.toLocaleString("en-GB")} people`]);
  if (c) { if (!i) rows.push(["Contact", [c.contact_name ?? "no named contact", c.contact_role].filter(Boolean).join(", ")]); rows.push(["Score", i ? `${Number(c.score)} points` : `${Number(c.score)} points, rank ${c.rank} in ${c.city}`]); if (c.signals.length) rows.push(["Signals", c.signals.map((s) => s.detail).join("; ")]); }
  return <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 wrap-anywhere">{rows.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>;
}

function Voice({ deal, reload }: { deal: Deal; reload: () => void }) {
  const { startSession, endSession } = useConversationControls(), { status } = useConversationStatus(), [msg, setMsg] = useState(""), id = useRef("");
  async function finish() {
    setMsg("Call ended. The result appears here in about 20 seconds.");
    for (let n = 0; n < 20; n++) { await new Promise((r) => setTimeout(r, 3000)); try { const r = await post("/api/voice/finish", { conversation_id: id.current }); if (r.ok) { setMsg(`Written to the pipeline: ${r.outcome ?? "no outcome"}.`); return reload(); } } catch (e) { return setMsg((e as Error).message); } }
    setMsg("The voice service is still processing. Reload the page in a minute.");
  }
  async function start() {
    setMsg("Connecting."); try {
      await navigator.mediaDevices.getUserMedia({ audio: true }).then((s) => s.getTracks().forEach((t) => t.stop()));
      const { signedUrl, variables } = await post("/api/voice/start", { pipeline_id: deal.id });
      startSession({ signedUrl, dynamicVariables: variables, clientTools: { book_slot: async ({ slot }: { slot: string }) => (await post("/api/voice/book", { pipeline_id: deal.id, slot })).result },
        onConnect: ({ conversationId }) => { id.current = conversationId; setMsg("Connected. You play the prospect."); }, onDisconnect: () => { if (id.current) finish(); }, onError: (m) => setMsg(String(m)) });
    } catch (e) { setMsg((e as Error).name === "NotAllowedError" ? "Allow the microphone to start the call." : (e as Error).message); }
  }
  const live = status === "connected" || status === "connecting";
  return <div className="mt-5 border-t border-line pt-4"><h3 className="font-semibold">Test the voice agent</h3><p className="mb-3 mt-1">You play an invented contact at {deal.name} and speak English. Try “We already have a canteen” or “That is too expensive”, then agree to a tasting. Takes about 2 minutes.</p><button className="btn btn-small" onClick={live ? () => endSession() : start}>{live ? "End call" : "Start simulated call"}</button><p role="status" className="mt-2 min-h-6 text-muted">{msg || "Runs in this browser with your microphone. Nobody is phoned."}</p></div>;
}
