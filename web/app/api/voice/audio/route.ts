import { db, eleven, fail, person } from "@/lib/server";

/** The recording of one call, for the team. It stays with the voice service; nobody gets a public link. */
export async function GET(req: Request) {
  if (!(await person(req))) return fail(403, "Not allowed.");
  const { data: c } = await db().from("calls").select("conversation_id,fields").eq("id", Number(new URL(req.url).searchParams.get("call"))).maybeSingle();
  if (!c || c.fields?.recording_consent !== "yes") return fail(404, "There is no recording of this call.");
  const r = await eleven(`conversations/${c.conversation_id}/audio`); if (!r.ok) return fail(404, "The voice service has no recording of this call.");
  return new Response(r.body, { headers: { "content-type": r.headers.get("content-type") ?? "audio/mpeg", "cache-control": "private, no-store" } });
}
