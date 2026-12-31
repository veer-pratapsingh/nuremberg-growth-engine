"use client";
import { useState } from "react";
import { sb, useRows, words, type Draft } from "@/lib/ops"; import { State, Tag } from "./ui";

export function Approvals({ canDecide }: { canDecide: boolean }) {
  const { rows, error, reload } = useRows<Draft>("drafts", () => sb().from("sequences").select("*,companies(id,name,rank,contact_name,contact_role)").order("step")), [pick, setPick] = useState<number | null>(null);
  const firms = [...new Map((rows ?? []).map((d) => [d.companies.id, d.companies])).values()].sort((a, b) => a.rank - b.rank), id = pick ?? firms[0]?.id, mine = rows?.filter((d) => d.companies.id === id) ?? [], firm = firms.find((f) => f.id === id);
  return (<>
    <h1 className="text-2xl font-bold">Approvals</h1><p className="mb-5 mt-1 max-w-2xl text-muted">Nothing leaves without a decision here, and nothing is sent afterwards: approved texts become files in the outbox. Email and LinkedIn messages also wait for the recipient&apos;s consent.</p>
    <State rows={rows} error={error} empty="No drafts yet. Start an outreach run on the Runs tab." />
    {firm && <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <nav aria-label="Companies" className="flex gap-1 overflow-x-auto lg:flex-col">{firms.map((f) => <button key={f.id} aria-current={f.id === id} onClick={() => setPick(f.id)} className="cursor-pointer whitespace-nowrap rounded-lg px-3 py-2 text-left aria-[current=true]:bg-brand aria-[current=true]:text-cream">{f.name}<span className="ml-2 text-sm opacity-75">{rows!.filter((d) => d.companies.id === f.id && d.status === "draft").length || ""}</span></button>)}</nav>
      <div><h2 className="text-xl font-bold">{firm.name}</h2><p className="mb-4 text-muted">{firm.contact_name ?? "No named contact"}{firm.contact_role && `, ${firm.contact_role}`}</p><ol className="grid gap-4">{mine.map((d) => <Item key={d.id} d={d} canDecide={canDecide} reload={reload} />)}</ol></div>
    </div>}
  </>);
}

function Item({ d, canDecide, reload }: { d: Draft; canDecide: boolean; reload: () => void }) {
  const [edit, setEdit] = useState<{ subject: string; body: string } | null>(null), [en, setEn] = useState(false), [msg, setMsg] = useState("");
  const save = async (v: object) => { const { error, count } = await sb().from("sequences").update(v, { count: "exact" }).eq("id", d.id); setMsg(error?.message ?? (count ? "" : "Not saved: your role cannot change drafts.")); if (!error) setEdit(null); reload(); };
  const download = async () => { const { data, error } = await sb().storage.from("files").createSignedUrl(d.file!, 60, { download: true }); if (error) setMsg("The file is not in the online storage."); else location.href = data.signedUrl; };
  return (
    <li className="rounded-xl bg-white p-5">
      <div className="flex flex-wrap items-center gap-3"><b>Day {d.day}: {words(d.channel)}</b><Tag>{d.status}</Tag><span className="text-sm text-muted">written for {words(d.persona)}</span></div>
      {d.check_result !== "ok" && <p className="mt-3 rounded-lg bg-pink-soft p-3 text-bad">Check {d.check_result}</p>}
      {d.note && <p className="mt-3 rounded-lg bg-cream p-3">{d.note}</p>}
      {edit ? <div className="mt-4 grid gap-3">{d.subject && <input aria-label="Subject" className="field" value={edit.subject} onChange={(e) => setEdit({ ...edit, subject: e.target.value })} />}<textarea aria-label="Text" className="field min-h-64" value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} /></div>
        : <div className="mt-4 max-w-[42rem]" lang={en ? "en" : "de"}>{d.subject && !en && <p className="mb-2 font-semibold">{d.subject}</p>}<p className="whitespace-pre-wrap">{en ? d.body_en : d.body}</p></div>}
      <div className="mt-4 flex flex-wrap gap-2">
        {edit ? <><button className="btn btn-small" onClick={() => save(edit)}>Save text</button><button className="btn btn-small btn-quiet" onClick={() => setEdit(null)}>Cancel</button></> : <>
          {canDecide && d.status === "draft" && <><button className="btn btn-small" onClick={() => save({ status: "approved" })}>Approve</button><button className="btn btn-small btn-quiet" onClick={() => save({ status: "rejected" })}>Reject</button></>}
          {canDecide && d.status !== "outbox" && d.status !== "rejected" && <button className="btn btn-small btn-quiet" onClick={() => setEdit({ subject: d.subject, body: d.body })}>{d.status === "approved" ? "Edit (needs approval again)" : "Edit"}</button>}
          {d.file && <button className="btn btn-small" onClick={download}>Download file</button>}
          {d.body_en && <button className="btn btn-small btn-quiet" onClick={() => setEn(!en)}>{en ? "Show German" : "Show English"}</button>}</>}
      </div>{msg && <p role="alert" className="mt-3 text-bad">{msg}</p>}
    </li>);
}
