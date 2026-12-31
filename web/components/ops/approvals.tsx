"use client";
import { useState } from "react";
import { sb, useRows, words, plural, type Draft } from "@/lib/ops"; import { Intro, State, Tag } from "./ui"; import { CityPick, NoOutreach, useTown, type City } from "./city";

const STATUS: Record<string, string> = { draft: "needs your decision", outbox: "file ready" };
/** Says what happens next, in words. The engine's own notes are short codes. */
const next = (d: Draft) => d.status === "outbox" ? "Download the file below. Nothing was sent." : d.status === "approved" ? (d.note?.startsWith("held") ? `On hold: this person has not agreed to be contacted by ${d.channel === "email" ? "email" : "LinkedIn"}. It is released only once they do.` : "The file is being made. This takes about 10 seconds.") : d.status === "rejected" && d.note?.startsWith("closed: ") ? `Closed: ${d.note.slice(8)}.` : "";
const unsaved = new Map<number, { subject: string; body: string }>();      // an edit survives a change of company or tab, until the page is reloaded

export function Approvals({ canDecide, at, ...where }: City & { canDecide: boolean; at: string }) {
  const { rows: all, error, reload } = useRows<Draft>("drafts", () => sb().from("sequences").select("*,companies(id,name,city,rank,contact_name,contact_role)").order("step")), [pick, setPick] = useState(Number(at)), rows = all?.filter((d) => d.companies.city === where.city);
  const firms = [...new Map((rows ?? []).map((d) => [d.companies.id, d.companies])).values()].sort((a, b) => a.rank - b.rank), open = rows?.filter((d) => d.status === "draft").length, id = firms.some((f) => f.id === pick) ? pick : firms[0]?.id, mine = rows?.filter((d) => d.companies.id === id) ?? [], firm = firms.find((f) => f.id === id);
  useTown(all?.find((d) => d.companies.id === Number(at))?.companies.city, where.pick);
  return (<>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><Intro title={open ? `${plural(open, "draft")} for ${where.city} ${canDecide ? open === 1 ? "needs a decision" : "need a decision" : "waiting"}` : "Approvals"}>{canDecide ? "Approving a letter makes a PDF to download." : "This login can read the drafts, not decide on them."} Emails and LinkedIn messages stay on hold until the person agrees to be contacted; letters and connection notes need only your approval. Nothing is sent from here.</Intro><CityPick {...where} /></div>
    <State rows={all} error={error} empty="No drafts yet." />{rows && !rows.length && where.city && <NoOutreach key={where.city} city={where.city} canDecide={canDecide} />}
    {firm && <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <nav aria-label="Companies" className="flex gap-1 overflow-x-auto lg:flex-col">{firms.map((f) => <button key={f.id} aria-current={f.id === id} onClick={() => setPick(f.id)} className="cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-left aria-[current=true]:bg-brand aria-[current=true]:text-cream">{f.name}<span className="ml-2 text-sm opacity-75">{rows!.filter((d) => d.companies.id === f.id && d.status === "draft").length || ""}</span></button>)}</nav>
      <div><h2 className="text-xl font-semibold wrap-anywhere">{firm.name}</h2><p className="mb-4 text-muted">{firm.contact_name ?? "No named contact"}{firm.contact_role && `, ${firm.contact_role}`}</p><ol className="grid grid-cols-[minmax(0,1fr)] gap-4">{mine.map((d) => <Item key={d.id} d={d} canDecide={canDecide} reload={reload} />)}</ol></div>
    </div>}
  </>);
}

function Item({ d, canDecide, reload }: { d: Draft; canDecide: boolean; reload: () => void }) {
  const [edit, keep] = useState(() => unsaved.get(d.id) ?? null), setEdit = (v: { subject: string; body: string } | null) => { if (v) unsaved.set(d.id, v); else unsaved.delete(d.id); keep(v); }, [en, setEn] = useState(false), [msg, setMsg] = useState("");
  const save = async (v: object) => { const { error, count } = await sb().from("sequences").update(v, { count: "exact" }).eq("id", d.id); setMsg(error?.message ?? (count ? "" : "Not saved: your role cannot change drafts.")); if (!error) setEdit(null); reload(); };
  const download = async () => { const { data, error } = await sb().storage.from("files").createSignedUrl(d.file!, 60, { download: true }); if (error) setMsg("The file is not in the online storage."); else location.href = data.signedUrl; };
  return (
    <li className="rounded-xl bg-white p-5">
      <div className="flex flex-wrap items-center gap-3"><b>Day {d.day}: {words(d.channel)}</b><Tag label={d.status === "draft" && !canDecide ? "waiting for a decision" : STATUS[d.status]}>{d.status}</Tag><span className="text-sm text-muted">written for {words(d.persona)}</span></div>
      {d.check_result === "changed by hand" ? <p role="status" className="mt-3 rounded-lg bg-cream p-3">Changed by hand after the last check. The English version follows with the next check.</p> : d.check_result !== "ok" && <p className="mt-3 rounded-lg bg-pink-soft p-3 text-bad">Check {d.check_result}</p>}
      {next(d) && <p role="status" className="mt-3 rounded-lg bg-cream p-3">{next(d)}</p>}
      {edit ? <div className="mt-4 grid gap-3">{d.subject && <input aria-label="Subject" className="field" value={edit.subject} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} />}<textarea aria-label="Text" className="field min-h-64" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></div>
        : <div className="mt-4 max-w-[42rem]" lang={en ? "en" : "de"}>{d.subject && !en && <p className="mb-2 font-semibold">{d.subject}</p>}<p className="whitespace-pre-wrap">{en ? d.body_en : d.body}</p></div>}
      <div className="mt-4 flex flex-wrap gap-2">
        {edit ? <><button className="btn btn-small" disabled={!edit.body.trim() || (!!d.subject && !edit.subject.trim())} onClick={() => save(edit)}>Save text</button><button className="btn btn-small btn-quiet" onClick={() => setEdit(null)}>Cancel</button></> : <>
          {canDecide && d.status === "draft" && <><button className="btn btn-small" onClick={() => save({ status: "approved" })}>Approve</button><button className="btn btn-small btn-quiet" onClick={() => save({ status: "rejected" })}>Reject</button></>}
          {canDecide && d.status !== "outbox" && d.status !== "rejected" && <button className="btn btn-small btn-quiet" onClick={() => setEdit({ subject: d.subject, body: d.body })}>{d.status === "approved" ? "Edit (needs approval again)" : "Edit"}</button>}
          {canDecide && d.status === "rejected" && (!d.note || d.note === "closed") && <button className="btn btn-small btn-quiet" onClick={() => save({ status: "draft", note: null })}>Undo reject</button>}
          {d.file && <button className="btn btn-small" onClick={download}>Download file</button>}
          {d.body_en && <button className="btn btn-small btn-quiet" onClick={() => setEn(!en)}>{en ? "Show German" : "Show English"}</button>}</>}
      </div>{msg && <p role="alert" className="mt-3 text-bad">{msg}</p>}
    </li>);
}
