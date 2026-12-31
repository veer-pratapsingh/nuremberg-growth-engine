"use client";
import { useEffect, useState } from "react";
import { cityName, sb, useRows, type Run } from "@/lib/ops";

/** One city for the whole dashboard: chosen once, kept when the tab changes. */
export type City = { city: string; names: string[]; pick: (c: string) => void };
export const CityPick = ({ city, names, pick }: City) => names.length > 1 ? <label className="flex items-center gap-2">City<select className="field w-auto" value={city} onChange={(e) => pick(e.target.value)}>{[...new Set([city, ...names])].map((n) => <option key={n} value={n}>{cityName(n)}</option>)}</select></label> : null;

/** A link to one company also switches to its city, once. */
export const useTown = (town: string | null | undefined, pick: City["pick"]) => useEffect(() => { if (town) pick(town); }, [town, pick]);

/** Finding companies and writing to them are two steps. Says so, and starts the second one. */
export function NoOutreach({ city, canDecide }: { city: string; canDecide: boolean }) {
  const { rows, reload } = useRows<Run>("outreach-runs", () => sb().from("runs").select("*").eq("kind", "outreach").order("id", { ascending: false }).limit(20)), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  const last = rows?.find((r) => (r.params.city ?? "Nürnberg") === city), live = last?.status === "requested" || last?.status === "running";
  if (city === "inbound") return <p className="rounded-xl bg-white p-6 text-muted">People who used the calculator came to us, so no cold outreach is written for them. Choose a city, or see them under Calculator.</p>;
  async function start() { setBusy(true); const { error } = await sb().from("runs").insert({ kind: "outreach", params: { city, limit: 10 } }); setMsg(error ? `Not started: ${error.message}` : ""); await reload(); setBusy(false); }
  return <div className="rounded-xl bg-white p-6"><h2 className="text-xl font-semibold">{live ? `Writing outreach for ${city}` : `No outreach for ${city} yet`}</h2>
    {live ? <p role="status" className="mt-2 text-muted">{last?.progress ?? "Waiting for its turn."} The drafts appear here on their own, usually within 2 minutes.</p>
      : <><p className="mt-2 max-w-2xl text-muted">The companies are found and ranked. The next step writes a letter, emails and LinkedIn messages for the best ten. They wait here for your decision.</p>{last?.status === "failed" && <p className="mt-2 text-bad">The last attempt failed: {last.errors.at(-1)?.error.slice(0, 200)}</p>}
        {canDecide && <button className="btn mt-4" disabled={busy} onClick={start}>Write outreach for {city}</button>}</>}
    {msg && <p role="alert" className="mt-3 font-medium text-bad">{msg}</p>}</div>;
}
