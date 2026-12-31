"use client";
import { useEffect, useState } from "react";
import { sb, type Role } from "@/lib/ops";
import { Approvals } from "@/components/ops/approvals"; import { Creatives } from "@/components/ops/creatives"; import { Leads } from "@/components/ops/leads"; import { Pipeline } from "@/components/ops/pipeline"; import { Runs } from "@/components/ops/runs";

const TABS = ["leads", "approvals", "pipeline", "creatives", "runs"] as const; type Tab = (typeof TABS)[number];
export default function Page() {
  const [who, setWho] = useState<{ role: Role | null } | null | undefined>(undefined), [tab, setTab] = useState<Tab>("leads");
  useEffect(() => {
    const look = async (id?: string) => setWho(id ? { role: (await sb().from("profiles").select("role").eq("user_id", id).maybeSingle()).data?.role ?? null } : null);
    // the callback must not wait on another Supabase call itself, hence the timeout
    const { data } = sb().auth.onAuthStateChange((_, s) => void setTimeout(() => look(s?.user.id), 0));
    const go = () => { const h = location.hash.slice(1) as Tab; if (TABS.includes(h)) setTab(h); }; go(); addEventListener("hashchange", go);
    return () => { data.subscription.unsubscribe(); removeEventListener("hashchange", go); };
  }, []);
  if (who === undefined) return <main className="wrap py-10" aria-busy="true">Loading</main>;
  if (!who) return <SignIn />;
  const canDecide = !!who.role && who.role !== "viewer";
  return (<div lang="en">
    <header className="on-dark bg-brand text-cream"><div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3"><b>Growth engine</b>
      <nav aria-label="Sections" className="flex gap-1 overflow-x-auto">{TABS.map((t) => <a key={t} href={`#${t}`} aria-current={t === tab ? "page" : undefined} className="rounded-lg px-3 py-2 capitalize aria-[current=page]:bg-lime aria-[current=page]:text-brand">{t}</a>)}</nav>
      <button className="btn btn-small btn-quiet" onClick={() => sb().auth.signOut()}>Sign out{who.role && ` (${who.role})`}</button></div></header>
    <main className="wrap py-8">{!who.role ? <p>This account has no role yet. An admin has to add it.</p> : tab === "leads" ? <Leads canDecide={canDecide} /> : tab === "approvals" ? <Approvals canDecide={canDecide} /> : tab === "pipeline" ? <Pipeline canDecide={canDecide} /> : tab === "creatives" ? <Creatives /> : <Runs role={who.role} />}</main></div>);
}
function SignIn() {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  return (<main lang="en" className="wrap grid min-h-dvh max-w-md content-center"><h1 className="text-3xl font-bold">Growth engine</h1>
    <form className="mt-6 grid gap-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const f = new FormData(e.currentTarget), { error } = await sb().auth.signInWithPassword({ email: String(f.get("email")), password: String(f.get("password")) }); setMsg(error?.message ?? ""); setBusy(false); }}>
      <label className="grid gap-1 font-medium">Email<input className="field font-normal" name="email" type="email" autoComplete="username" required /></label><label className="grid gap-1 font-medium">Password<input className="field font-normal" name="password" type="password" autoComplete="current-password" required /></label>
      <button className="btn" disabled={busy}>Sign in</button><p role="alert" className="min-h-6 text-bad">{msg}</p></form></main>);
}
