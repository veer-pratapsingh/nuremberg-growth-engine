import { db, fail } from "@/lib/server";
export async function POST(req: Request) {
  const { t, off } = await req.json().catch(() => ({})); if (typeof t !== "string" || !/^[0-9a-f]{64}$/.test(t)) return fail(400, "Der Link ist unvollständig.");
  const { data, error } = await db().rpc(off ? "withdraw_optin" : "confirm_optin", { tok: t });
  if (error) { console.error(error); return fail(500, "Das hat nicht geklappt. Bitte noch einmal versuchen."); }
  return data > 0 ? Response.json({ ok: true }) : fail(404, off ? "Diesen Link kennen wir nicht. Bitte öffnet ihn noch einmal aus der Mail." : "Der Link ist abgelaufen oder wurde schon widerrufen.");
}
