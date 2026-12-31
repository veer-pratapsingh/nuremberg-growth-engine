"use client";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { sb, useRows, type Role } from "@/lib/ops";
import { Approvals } from "@/components/ops/approvals"; import type { City } from "@/components/ops/city"; import { SignUps } from "@/components/ops/signups"; import { Creatives } from "@/components/ops/creatives"; import { Leads } from "@/components/ops/leads"; import { Pipeline } from "@/components/ops/pipeline"; import { Lift } from "@/components/elevator"; import { Runs } from "@/components/ops/runs";

/** Shown in the phone's bottom bar, where the words alone are too small to aim at. */
const ICON = { leads: "M4 20V8l8-4 8 4v12M9 20v-5h6v5", approvals: "M4 12.5 9.5 18 20 7", pipeline: "M4 6h16M4 12h11M4 18h6", creatives: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4", calculator: "M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01", runs: "M7 4.5v15l12-7.5z" };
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
  const still = useReducedMotion(), canDecide = !!role && role !== "viewer", { rows } = useRows<{ city: string }>("cities", () => sb().from("companies").select("city")), [chosen, setChosen] = useState(() => sessionStorage.getItem("city") ?? "");
  const count = new Map<string, number>(); for (const r of rows ?? []) count.set(r.city, (count.get(r.city) ?? 0) + 1);
  const names = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!);
  const [seen, setSeen] = useState(""); if (arg !== seen) { setSeen(arg); if (arg && Number.isNaN(Number(arg))) setChosen(arg); }      // #leads/Bamberg picks the city, #approvals/12 a company
  useEffect(() => { if (chosen) sessionStorage.setItem("city", chosen); }, [chosen]);
  const c: City = { city: (rows ? names.find((n) => n === chosen) : chosen) || names[0] || "", names, pick: setChosen };      // a city without companies, such as a typo in a link, falls back
  return (<div lang="en">
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-5"><div className="relative mx-auto flex h-14 max-w-[76rem] items-center justify-between gap-3 pl-5 pr-2">
      {/* the blur sits on its own layer: on the header it would trap the phone's bottom bar inside */}
      <span aria-hidden className="absolute inset-0 rounded-full bg-white/95 shadow-float backdrop-blur-md" /><b className="relative whitespace-nowrap text-lg font-semibold tracking-tight text-brand">Growth engine</b>
      <nav aria-label="Sections" className="flex max-lg:fixed max-lg:inset-x-3 max-lg:bottom-3 max-lg:z-40 max-lg:justify-between max-lg:rounded-3xl max-lg:bg-white max-lg:p-1.5 max-lg:shadow-float lg:relative">{TABS.map((t) => <a key={t} href={`#${t}`} aria-current={t === tab ? "page" : undefined} className="relative rounded-full px-3.5 py-2 font-medium capitalize text-brand max-lg:flex-1 max-lg:rounded-2xl max-lg:px-0 max-lg:py-1.5 max-lg:text-center max-lg:text-[0.72rem]">
        {t === tab && <motion.span aria-hidden layoutId="tab" className="absolute inset-0 rounded-[inherit] bg-lime" transition={still ? { duration: 0 } : { type: "spring", duration: 0.3, bounce: 0 }} />}
        <svg viewBox="0 0 24 24" aria-hidden className="relative mx-auto size-5 lg:hidden"><path d={ICON[t]} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg><span className="relative">{t}</span></a>)}</nav>
      <span className="relative flex items-center gap-4 whitespace-nowrap max-sm:gap-3"><a href="/plan.pdf" target="_blank" aria-label="Numbers and 30-day plan" className="text-[0.95rem] underline underline-offset-4">30-day plan</a><button className="btn btn-small btn-quiet" onClick={() => sb().auth.signOut()}>Sign out{role && <span className="ml-1 max-sm:hidden">({role})</span>}</button></span></div></header>
    <main key={tab} className="tab-in wrap py-8 max-lg:pb-28">{!role ? <p>This account has no role yet. An admin has to add it.</p> : tab === "leads" ? <Leads {...c} canDecide={canDecide} /> : tab === "approvals" ? <Approvals key={arg} at={arg} {...c} canDecide={canDecide} /> : tab === "pipeline" ? <Pipeline key={arg} at={arg} {...c} canDecide={canDecide} canEdit={role === "admin" || role === "approver"} /> : tab === "creatives" ? <Creatives /> : tab === "calculator" ? <SignUps /> : <Runs role={role} {...c} />}</main></div>);
}
function SignIn() {
  const [msg, setMsg] = useState(""), [busy, setBusy] = useState(false);
  return (<main lang="en" className="grid min-h-dvh gap-3 p-3 sm:p-5 lg:grid-cols-2"><div className="on-dark flex flex-col rounded-[2rem] bg-brand p-7 text-cream sm:p-12"><div className="m-auto w-full max-w-sm max-lg:hidden" aria-hidden><Lift dark /></div><h1 className="rise text-[clamp(2.5rem,5vw,4.5rem)] font-medium leading-none">Growth engine</h1><p className="rise mt-4 max-w-[30rem] text-lg text-cream/85" style={{ "--d": "70ms" } as React.CSSProperties}>Leads, outreach, calls and ads for the Nuremberg launch. Case study prototype: nothing here contacts anyone.</p></div>
    <div className="mx-auto grid w-full max-w-md content-center p-4 py-10"><form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const f = new FormData(e.currentTarget), { error } = await sb().auth.signInWithPassword({ email: String(f.get("email")), password: String(f.get("password")) }); setMsg(error?.message ?? ""); setBusy(false); }}>
      <label className="grid gap-1 font-medium">Email<input className="field font-normal" name="email" type="email" autoComplete="username" required /></label><label className="grid gap-1 font-medium">Password<input className="field font-normal" name="password" type="password" autoComplete="current-password" required /></label>
      <button className="btn" disabled={busy}>Sign in</button><p role="alert" className="min-h-6 text-bad">{msg}</p></form><p className="text-muted">Looking for the public page? <a href="/" className="underline underline-offset-4">Open the lunch calculator</a></p></div></main>);
}
