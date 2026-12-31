import { canCall, db, eleven, fail } from "@/lib/server";

/** Two free slots: the next working days at least three days out, 11:30 in Berlin (UTC+1 in winter, UTC+2 in summer). */
function slots() {
  const out: Date[] = [];
  for (let d = 3; out.length < 2; d++) {
    const t = new Date(); t.setUTCDate(t.getUTCDate() + d); t.setUTCHours(10, 30, 0, 0);
    const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Europe/Berlin" }).format(t)); t.setUTCHours(t.getUTCHours() - (h - 11));
    if (t.getUTCDay() % 6) out.push(t);
  }
  return out;
}
export async function POST(req: Request) {
  const who = await canCall(req); if (!who) return fail(403, "This login cannot start a simulated call.");
  const agent = process.env.ELEVENLABS_AGENT_ID; if (!agent) return fail(503, "ELEVENLABS_AGENT_ID is not set. Run: python -m engine.voice");
  const { pipeline_id } = await req.json().catch(() => ({}));
  const { data: p } = await db().from("pipeline").select("id,name,origin,inbound(name,headcount),companies(contact_name,contact_role,signals(type,detail))").eq("id", Number(pipeline_id)).maybeSingle();
  if (!p) return fail(404, "Unknown lead.");
  const { data: taken } = await db().from("pipeline").select("booked_slot").not("booked_slot", "is", null);
  const free = slots().filter((s) => !taken?.some((t) => +new Date(t.booked_slot) === +s)); const [a, b] = [free[0] ?? slots()[0], free[1] ?? slots()[1]];
  const c = p.companies as unknown as { contact_name: string | null; contact_role: string | null; signals: { type: string; detail: string }[] } | null, i = p.inbound as unknown as { name: string; headcount: number } | null;
  const order = ["office_move", "hiring_office_hr", "benefits_or_rto", "hiring_volume"], sig = c?.signals?.sort((x, y) => order.indexOf(x.type) - order.indexOf(y.type))[0];
  const say = (d: Date) => new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }).format(d);
  const { data: free_call, error } = await db().rpc("start_call", { who: who.id }); if (error) return fail(500, "The call could not be started."); if (!free_call) return fail(429, "Daily limit reached: 5 simulated calls in 24 hours.");
  const r = await eleven(`conversation/get-signed-url?agent_id=${agent}`); if (!r.ok) return fail(502, `Voice service answered ${r.status}.`);
  return Response.json({ signedUrl: (await r.json()).signed_url, variables: {
    pipeline_id: String(p.id), company_name: p.name, recipient: i?.name ?? c?.contact_name ?? "the person responsible for lunch", recipient_role: c?.contact_role ?? "not known",
    reason: i ? `they used the lunch calculator for ${i.headcount} people and asked for the result` : sig ? `public information about the company: ${sig.detail}` : "no specific signal",
    slot_1: say(a), slot_1_iso: a.toISOString(), slot_2: say(b), slot_2_iso: b.toISOString(), today: say(new Date()) } });
}
