"use client";
import { ConversationProvider, useConversationControls, useConversationStatus } from "@elevenlabs/react";
import { useRef, useState } from "react";
import { post, sb, useRows, when, words, type Deal } from "@/lib/ops"; import { State, Tag } from "./ui";

export function Pipeline({ canDecide }: { canDecide: boolean }) {
  const { rows, error, reload } = useRows<Deal>("pipeline", () => sb().from("pipeline").select("*,calls(*),inbound(name,headcount,followup_status)").order("updated_at", { ascending: false })), [open, setOpen] = useState<number | null>(null), deal = rows?.find((r) => r.id === open);
  return (<ConversationProvider>
    <h1 className="mb-5 text-2xl font-bold">Pipeline and calls</h1>
    <State rows={rows} error={error} empty="No leads in the pipeline yet. They arrive from outreach drafts and from the calculator." />
    {!!rows?.length && <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="overflow-x-auto rounded-xl bg-white"><table className="w-full min-w-[38rem] text-left"><thead className="text-sm text-muted"><tr>{["Lead", "Status", "Next step", "Due"].map((h) => <th key={h} scope="col" className="px-4 py-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map((d) => <tr key={d.id} className={`border-t border-line align-top ${d.id === open ? "bg-cream" : ""}`}><td className="px-4 py-3"><button className="cursor-pointer text-left font-semibold underline-offset-4 hover:underline" aria-pressed={d.id === open} onClick={() => setOpen(d.id)}>{d.name}</button><span className="block text-sm text-muted">{d.origin}{d.inbound && `, follow-up mail ${d.inbound.followup_status}`}</span></td><td className="px-4 py-3"><Tag>{d.status}</Tag></td><td className="px-4 py-3">{d.next_step}</td><td className="whitespace-nowrap px-4 py-3 tabular-nums">{d.booked_slot ? when(d.booked_slot) : d.due_on}</td></tr>)}</tbody></table></div>
      {deal ? <section key={deal.id} aria-label={deal.name} className="rounded-xl bg-white p-5"><h2 className="text-xl font-bold">{deal.name}</h2>{canDecide && <Voice deal={deal} reload={reload} />}
        {[...deal.calls].sort((a, b) => b.id - a.id).map((c) => <article key={c.id} className="mt-5 border-t border-line pt-4"><p className="font-semibold">{c.outcome ?? c.call_status} <span className="font-normal text-muted">({when(c.created_at)}, {c.duration_secs} s, simulated)</span></p><p className="mt-2">{c.summary}</p>
          {!!c.objections.length && <p className="mt-2"><b>Objections:</b> {c.objections.join("; ")}</p>}{!!c.open_questions.length && <p className="mt-2"><b>Open questions:</b> {c.open_questions.join("; ")}</p>}
          <dl className="mt-2">{Object.entries(c.fields).filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex gap-2"><dt className="text-muted">{words(k)}</dt><dd>{v}</dd></div>)}</dl>
          <details className="mt-3"><summary className="cursor-pointer font-medium">Transcript</summary>{c.transcript.map((t, i) => <p key={i} className="mt-2"><b>{t.role === "agent" ? "Agent" : "Prospect"}:</b> {t.text}</p>)}</details></article>)}
        {!deal.calls.length && <p className="mt-4 text-muted">No calls yet.</p>}</section> : <p className="rounded-xl bg-white p-5 text-muted">Pick a lead to see its calls or start a simulated one.</p>}
    </div>}
  </ConversationProvider>);
}

function Voice({ deal, reload }: { deal: Deal; reload: () => void }) {
  const { startSession, endSession } = useConversationControls(), { status } = useConversationStatus(), [msg, setMsg] = useState(""), id = useRef("");
  async function finish() {
    setMsg("Reading the result from the voice service.");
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
  return <div className="mt-3"><button className="btn btn-small" onClick={live ? () => endSession() : start}>{live ? "End call" : "Start simulated call"}</button><p role="status" className="mt-2 min-h-6 text-muted">{msg || "Runs in this browser tab. No phone number is dialled."}</p></div>;
}
