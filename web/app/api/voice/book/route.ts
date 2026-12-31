import { canCall, db, fail } from "@/lib/server";
export async function POST(req: Request) {
  if (!(await canCall(req))) return fail(403, "Not allowed.");
  const { pipeline_id, slot } = await req.json().catch(() => ({})); const d = new Date(slot);
  if (!Number(pipeline_id) || isNaN(+d)) return Response.json({ result: "invalid slot" });
  const { data, error } = await db().rpc("book_slot", { pid: Number(pipeline_id), slot: d.toISOString() });
  return Response.json({ result: error ? "could not be saved, offer a callback" : data });
}
