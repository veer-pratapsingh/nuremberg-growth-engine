import { createClient } from "@supabase/supabase-js";
const need = (k: string) => { const v = process.env[k]; if (!v) throw new Error(`${k} is not set`); return v; };

/** Secret key: server only, never import this file from a client component. */
export const db = () => createClient(need("SUPABASE_URL"), need("SUPABASE_SECRET_KEY"), { auth: { persistSession: false } });

/** The signed-in person with their role, or null. */
export async function person(req: Request): Promise<{ id: string; role: string } | null> {
  const token = req.headers.get("authorization")?.replace(/^Bearer /, ""); if (!token) return null;
  const { data } = await db().auth.getUser(token); if (!data.user) return null;
  const role = (await db().from("profiles").select("role").eq("user_id", data.user.id).maybeSingle()).data?.role; return role ? { id: data.user.id, role } : null;
}
/** The person, if they may run simulated calls. */
export const canCall = async (req: Request) => { const p = await person(req); return p && ["admin", "approver", "reviewer"].includes(p.role) ? p : null; };
export const fail = (status: number, error: string) => Response.json({ error }, { status });

export const eleven = (path: string, init?: RequestInit) =>
  fetch(`https://api.elevenlabs.io/v1/convai/${path}`, { ...init, headers: { "xi-api-key": need("ELEVENLABS_API_KEY"), "content-type": "application/json" }, cache: "no-store" });
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
