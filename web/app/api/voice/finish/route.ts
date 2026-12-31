import { canCall, db, eleven, fail } from "@/lib/server";

/** Reads the finished call straight from ElevenLabs, so nothing the browser says is trusted, and writes it back. */
export async function POST(req: Request) {
  if (!(await canCall(req))) return fail(403, "Not allowed.");
  const { conversation_id: id } = await req.json().catch(() => ({})); if (!/^conv_\w+$/.test(id ?? "")) return fail(400, "No conversation.");
  const r = await eleven(`conversations/${id}`); if (!r.ok) return fail(502, `Voice service answered ${r.status}.`);
  const c = await r.json(); if (c.agent_id !== process.env.ELEVENLABS_AGENT_ID) return fail(403, "Not our agent.");
  if (!["done", "failed"].includes(c.status)) return Response.json({ pending: true });
  const got = Object.fromEntries(Object.entries(c.analysis?.data_collection_results ?? {}).map(([k, v]) => [k, (v as { value: unknown }).value]));
  const list = (v: unknown) => (typeof v === "string" ? v.split(";").map((s) => s.trim()).filter((s) => s && !/^none\.?$/i.test(s)) : []), yes = (v: unknown) => (v === true || v === "true" ? "yes" : "no");
  const transcript = (c.transcript ?? []).filter((t: { message?: string }) => t.message).map((t: { role: string; message: string; time_in_call_secs: number }) => ({ role: t.role, text: t.message, at: t.time_in_call_secs }));
  const secs = c.metadata?.call_duration_secs ?? 0, spoke = transcript.some((t: { role: string; text: string }) => t.role === "user" && /\p{L}/u.test(t.text));
  // a spoken yes to email counts only when the recording can prove it
  const p = { conversation_id: id, pipeline_id: Number(c.conversation_initiation_client_data?.dynamic_variables?.pipeline_id) || null,
    call_status: c.status === "failed" ? "failed" : !spoke ? "no answer" : got.outcome ? "completed" : "ended early", outcome: spoke ? got.outcome ?? null : null, next_step: !spoke ? "Nobody answered. Try again tomorrow." : got.next_step ?? "Read the call summary and decide", summary: c.analysis?.transcript_summary ?? null,
    objections: list(got.objections), open_questions: list(got.open_questions), duration_secs: secs, transcript,
    fields: { headcount_on_site: got.headcount_on_site ?? null, current_lunch: got.current_lunch ?? null, recording_consent: yes(got.recording_consent), email_consent: spoke && yes(got.recording_consent) === "yes" ? yes(got.email_consent) : "no", email_consent_quote: got.email_consent_quote ?? null } };
  const keep = !spoke || p.fields.recording_consent === "yes"; if (!keep) p.transcript = [];
  const { error } = await db().rpc("record_call", { p }); if (error) { console.error(error); return fail(500, "The result could not be saved."); }
  if (!keep) { const d = await eleven(`conversations/${id}`, { method: "DELETE" }); if (!d.ok) console.error("recording without consent was not deleted", id, d.status); }
  return Response.json({ ok: true, outcome: p.outcome });
}
