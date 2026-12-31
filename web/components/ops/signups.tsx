"use client";
import { euro, sb, useRows, when, type SignUp } from "@/lib/ops"; import { Intro, State, Tag } from "./ui";

const agreed = (s: SignUp) => s.consents.map((c) => `${c.channel === "email" ? "email" : "AI call"}: ${c.withdrawn_at ? "withdrawn" : c.confirmed_at ? "confirmed" : "ticked, not confirmed yet"}`).join(", ") || "none";
/** Build 4 inside the engine: the public page, and what happens to everyone who uses it. */
export function SignUps() {
  const { rows, error } = useRows<SignUp>("signups", () => sb().from("inbound").select("id,name,company,email,headcount,result,followup_status,enriched_at,created_at,source:inputs->>source,companies(name,rank,city),consents(channel,confirmed_at,withdrawn_at),pipeline(id,next_step)").order("id", { ascending: false }).limit(50));
  return (<>
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4"><Intro title="Calculator">The public page that brings companies to us. A sign-up gets the result by email, becomes a task in the pipeline, and the engine looks up the company.</Intro><a className="btn btn-small" href="/" target="_blank">Open the public page</a></div>
    <State rows={rows} error={error} empty="No sign-ups yet. Use the calculator with an invented company and your own email: the sign-up appears here within 5 seconds." />
    {!!rows?.length && <ul className="grid gap-3">{rows.map((s) => { const task = [s.pipeline ?? []].flat()[0]; return <li key={s.id} className="rounded-xl bg-white p-5">
      <div className="flex flex-wrap items-baseline gap-x-3"><b className="text-lg wrap-anywhere">{s.company}</b><span className="text-muted wrap-anywhere">{s.name}, {s.email}, {when(s.created_at)}</span></div>
      {s.companies && <p className="mt-1">{s.source?.startsWith("letter") ? "Came through the QR code in our letter to" : "Matched to"} <a className="underline underline-offset-4" href="#leads">{s.companies.name}</a>{s.companies.rank && `, rank ${s.companies.rank} in ${s.companies.city}`}</p>}
      <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-4 [&_dt]:text-sm [&_dt]:text-muted">
        <div><dt>Calculated</dt><dd>{euro(s.result.total)} a month, {s.headcount.toLocaleString("en-GB")} people</dd></div>
        <div><dt>Result by email</dt><dd><Tag label={s.followup_status.startsWith("failed") ? "not delivered" : s.followup_status}>{s.followup_status === "sent" ? "done" : s.followup_status.startsWith("failed") ? "failed" : "requested"}</Tag></dd></div>
        <div><dt>Permission to contact</dt><dd>{agreed(s)}</dd></div>
        <div><dt>Task for sales</dt><dd>{task ? <a className="underline underline-offset-4" href={`#pipeline/${task.id}`}>{task.next_step ?? "Open the lead"}</a> : "none"}{!s.enriched_at && <span className="block text-sm text-muted">Company is being looked up</span>}</dd></div>
      </dl></li>; })}</ul>}
    <iframe src="/" title="Public calculator" loading="lazy" className="mt-8 h-[46rem] w-full rounded-xl border border-line max-md:hidden" />
  </>);
}
