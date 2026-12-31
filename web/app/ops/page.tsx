"use client";
import { useEffect, useState } from "react";
import { sb, useRows, type Role } from "@/lib/ops";
import { Approvals } from "@/components/ops/approvals"; import type { City } from "@/components/ops/city"; import { SignUps } from "@/components/ops/signups"; import { Creatives } from "@/components/ops/creatives"; import { Leads } from "@/components/ops/leads"; import { Pipeline } from "@/components/ops/pipeline"; import { Runs } from "@/components/ops/runs";

const TABS = ["leads", "approvals", "pipeline", "creatives", "calculator", "runs"] as const; type Tab = (typeof TABS)[number];
export default function Page() {
  const [who, setWho] = useState<{ role: Role | null } | null | undefined>(undefined), [[tab, arg], setAt] = useState<[Tab, string]>(["leads", ""]);
  useEffect(() => {
    const look = async (id?: string) => setWho(id ? { role: (await sb().from("profiles").select("role").eq("user_id", id).maybeSingle()).data?.role ?? null } : null);
    // the callback must not wait on another Supabase call itself, hence the timeout
    const { data } = sb().auth.onAuthStateChange((_, s) => void setTimeout(() => look(s?.user.id), 0));
    const go = () => { const [h, a = ""] = location.hash.slice(1).split("/"); let v = ""; try { v = decodeURIComponent(a); } catch {} if (TABS.includes(h as Tab)) setAt([h as Tab, v]); }; go(); addEventListener("hashchange", go);
    return () => { data.subscription.unsubscribe(); removeEventListener("hashchange", go); };
  }, []);
  if (who === undefined) return <main className="wrap py-10" aria-busy="true">Loading</main>;
  if (!who) return <SignIn />;
  return <Desk role={who.role} tab={tab} arg={arg} />;
}
function Desk({ role, tab, arg }: { role: Role | null; tab: Tab; arg: string }) {
  const canDecide = !!role && role !== "viewer", { rows } = useRows<{ city: string }>("cities", () => sb().from("companies").select("city")), [chosen, setChosen] = useState(() => sessionStorage.getItem("city") ?? "");
  const count = new Map<string, number>(); for (const r of rows ?? []) count.set(r.city, (count.get(r.city) ?? 0) + 1);
  const names = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!);
  const [seen, setSeen] = useState(""); if (arg !== seen) { setSeen(arg); if (arg && Number.isNaN(Number(arg))) setChosen(arg); }      // #leads/Bamberg picks the city, #approvals/12 a company
  useEffect(() => { if (chosen) sessionStorage.setItem("city", chosen); }, [chosen]);
  const c: City = { city: (rows ? names.find((n) => n === chosen) : chosen) || names[0] || "", names, pick: setChosen };      // a city without companies, such as a typo in a link, falls back
  return (<div lang="en">
    <header className="on-dark bg-brand text-cream"><div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3"><b>Growth engine</b>
      <nav aria-label="Sections" className="flex flex-wrap gap-1 max-lg:order-last max-lg:w-full">{TABS.map((t) => <a key={t} href={`#${t}`} aria-current={t === tab ? "page" : undefined} className="rounded-lg px-3 py-2 capitalize aria-[current=page]:bg-lime aria-[current=page]:text-brand">{t}</a>)}</nav>
      <span className="flex items-center gap-4"><a href="/plan.pdf" target="_blank" className="underline underline-offset-4">Numbers and 30-day plan</a><button className="btn btn-small btn-quiet" onClick={() => sb().auth.signOut()}>Sign out{role && ` (${role})`}</button></span></div></header>
    <main className="wrap py-8">{!role ? <p>This account has no role yet. An admin has to add it.</p> : tab === "leads" ? <Leads {...c} canDecide={canDecide} /> : tab === "approvals" ? <Approvals key={arg} at={arg} {...c} canDecide={canDecide} /> : tab === "pipeline" ? <Pipeline key={arg} at={arg} {...c} canDecide={canDecide} canEdit={role === "admin" || role === "approver"} /> : tab === "creatives" ? <Creatives /> : tab === "calculator" ? <SignUps /> : <Runs role={role} {...c} />}</main></div>);
}
function SignIn() {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  return (<main lang="en" className="wrap grid min-h-dvh max-w-md content-center"><h1 className="text-3xl font-bold">Growth engine</h1><p className="mt-2 text-muted">Leads, outreach, calls and ads for the Nuremberg launch. Case study prototype: nothing here contacts anyone.</p>
    <form className="mt-6 grid gap-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const f = new FormData(e.currentTarget), { error } = await sb().auth.signInWithPassword({ email: String(f.get("email")), password: String(f.get("password")) }); setMsg(error?.message ?? ""); setBusy(false); }}>
      <label className="grid gap-1 font-medium">Email<input className="field font-normal" name="email" type="email" autoComplete="username" required /></label><label className="grid gap-1 font-medium">Password<input className="field font-normal" name="password" type="password" autoComplete="current-password" required /></label>
      <button className="btn" disabled={busy}>Sign in</button><p role="alert" className="min-h-6 text-bad">{msg}</p></form><p className="text-muted">Looking for the public page? <a href="/" className="underline underline-offset-4">Open the lunch calculator</a></p></main>);
}
