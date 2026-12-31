"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";

let c: SupabaseClient | null = null;
/** Publishable key only: what a person sees or changes is decided by row level security, not by this page. */
export const sb = () => (c ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_KEY!));
export async function post(path: string, body: object) {
  const { data } = await sb().auth.getSession();
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify(body) }), d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? `Server answered ${r.status}`); return d;
}

export async function recording(call: number) {
  const { data } = await sb().auth.getSession(), r = await fetch(`/api/voice/audio?call=${call}`, { headers: { authorization: `Bearer ${data.session?.access_token}` } });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `Server answered ${r.status}`); return URL.createObjectURL(await r.blob());
}

/** Rows of one query, refreshed every few seconds so the page follows the worker. `key` changes when the query does. */
// shortcut: polling, switch to Supabase Realtime when more than a handful of people keep the page open
export function useRows<T>(key: string, ask: () => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const [s, set] = useState<{ key: string; rows: T[] | null; error: string }>({ key: "", rows: null, error: "" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => { const { data, error } = await ask(); set((o) => ({ key, rows: error ? (o.key === key ? o.rows : null) : (data as T[]), error: error?.message ?? "" })); }, [key]);
  useEffect(() => { load(); const t = setInterval(() => document.hidden || load(), 5000); return () => clearInterval(t); }, [load]);
  return { rows: s.key === key ? s.rows : null, error: s.error, reload: load };
}
export type Role = "admin" | "approver" | "reviewer" | "viewer";
export type Setting = { name: string; file_value: unknown; value: unknown };
export type Signal = { type: string; detail: string; quote: string | null; url: string | null; seen_on: string | null };
export type Company = { id: number; rank: number; name: string; website: string; address: string | null; industry: string; headcount_band: string; headcount_note: string; canteen: string; onsite_share: string; contact_name: string | null; contact_role: string | null; contact_source: string | null; checked_on: string | null; score: number; breakdown: Record<string, number>; evidence: Record<string, { quote: string; url: string }>; signals: Signal[] };
export type Draft = { id: number; step: number; day: number; channel: string; persona: string; subject: string; body: string; body_en: string; check_result: string; status: string; note: string | null; file: string | null; companies: { id: number; name: string; city: string; rank: number; contact_name: string | null; contact_role: string | null } };
export type Call = { id: number; outcome: string | null; call_status: string; summary: string | null; objections: string[]; open_questions: string[]; fields: Record<string, string | null>; transcript: { role: string; text: string; at: number }[]; duration_secs: number; created_at: string };
export type Deal = { id: number; name: string; origin: string; status: string; next_step: string | null; due_on: string | null; booked_slot: string | null; company_id: number | null; updated_at: string; calls: Call[]; inbound: { name: string; email: string; headcount: number; followup_status: string; result: { total: number } } | null; companies: { city: string; rank: number; score: number; contact_name: string | null; contact_role: string | null; signals: { detail: string }[] } | null };
export type SignUp = { id: number; name: string; company: string; email: string; headcount: number; result: { total: number }; followup_status: string; enriched_at: string | null; created_at: string; source: string | null; companies: { name: string; rank: number | null; city: string } | null; consents: { channel: string; confirmed_at: string | null; withdrawn_at: string | null }[]; pipeline: { id: number; next_step: string | null }[] | { id: number; next_step: string | null } | null };
export type Run = { id: number; kind: string; params: Record<string, unknown>; status: string; progress: string | null; counts: Record<string, number>; errors: { company?: string; error: string }[]; llm_usd: number; searches_used: number; created_at: string; started_at: string | null; finished_at: string | null };
export type Creative = { id: string; batch: string; angle: string; persona: string; hook: string; format: string; status: string; reason: string | null; url: string | null; results: Record<string, number> | null };
const LABEL: Record<string, string> = { headcount: "people on site", decision_maker: "named contact", linkedin_note: "LinkedIn note", linkedin_message: "LinkedIn message", ceo: "CEO", cfo: "CFO", hiring_office_hr: "office or HR hiring", hiring_volume: "local vacancies", benefits_or_rto: "benefits or office days", onsite_share: "on-site share", hr: "HR", people_or_office: "HR, office or facility", recruiter: "recruiter named in a job ad" };
const ANGLE: Record<string, string> = { rut: "same lunch every day", invite: "team chat about lunch", inbox: "group order inbox", expense: "receipt with a cap", subsidy: "tax-free subsidy", magnet: "reason to come in", notice: "notice board", canteen: "canteen with 0 m²", bowl: "diary of a bowl", variety: "25 dishes a week", migration: "nature documentary", tender: "mock tender", weather: "rainy day", fridge: "office fridge", calendar: "one invoice a month" };
export const angle = (s: string) => ANGLE[s] ?? words(s);
export const cityName = (s: string) => (s === "inbound" ? "calculator sign-ups" : s);
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const euro = (n: number) => `€${Math.round(n).toLocaleString("en-GB")}`;
export const words = (s: string) => LABEL[s] ?? s.replaceAll("_", " ");
/** Opens as a table in Excel. A leading = + - @ from a website must not run as a formula. */
export function saveCsv(name: string, rows: Record<string, unknown>[]) {
  const cell = (v: unknown) => { const s = String(v ?? ""); return `"${(typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`; }, head = Object.keys(rows[0]);
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\ufeff" + [head.map(cell), ...rows.map((r) => head.map((h) => cell(r[h])))].map((r) => r.join(",")).join("\r\n")], { type: "text/csv" })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export const when = (s: string) => new Date(s).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
