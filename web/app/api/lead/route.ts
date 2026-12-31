import { CONSENTS, CONSENT_VERSION } from "@/lib/consent";
import { db, esc, fail } from "@/lib/server";
import { eur, memoQuery, monthly, parseInputs } from "@/lib/subsidy";

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.length <= max && !/[\r\n]/.test(v) ? v.trim() : null);

export async function POST(req: Request) {
  const b = await req.json().catch(() => null); if (!b) return fail(400, "Ungültige Anfrage.");
  if (b.website) return Response.json({ ok: true, mail: false });                      // hidden field: only bots fill it
  const name = text(b.name, 100), company = text(b.company, 120), email = text(b.email, 200), inputs = parseInputs(b.inputs);
  if (!name || !company || !inputs || !email || !/^[^\s@<>,;]+@[^\s@<>,;]+\.[a-z]{2,}$/i.test(email)) return fail(400, "Bitte prüft Name, Firma und E-Mail.");
  const code = text(b.code, 20), source = text(b.source, 60);                             // from the QR code in a letter or the link in an ad
  const result = monthly(inputs);                                                       // computed here, never taken from the browser
  const consents = (Object.keys(CONSENTS) as (keyof typeof CONSENTS)[]).filter((k) => b.consents?.[k] === true).map((channel) => ({ channel, text: CONSENTS[channel], version: CONSENT_VERSION }));
  const { data, error } = await db().rpc("capture_lead", { p: { name, company, email, headcount: Math.round(inputs.headcount), code, inputs: source ? { ...inputs, source } : inputs, result, consents } });
  if (error) { const busy = error.message.includes("rate_limited"); if (!busy) console.error("capture_lead", error); return fail(busy ? 429 : 500, busy ? "Heute kamen schon mehrere Anfragen von dieser Adresse. Bitte morgen noch einmal." : "Speichern hat nicht geklappt. Bitte noch einmal versuchen."); }

  const base = process.env.SITE_URL ?? new URL(req.url).origin, link = `${base}/bestaetigen?t=${data.token}`;
  const row = (a: string, v: string) => `<tr><td style="padding:8px 0;border-bottom:1px solid #d9d9d9">${a}</td><td style="padding:8px 0;border-bottom:1px solid #d9d9d9;text-align:right"><b>${v}</b></td></tr>`;
  const html = `<div style="font:16px/1.55 Figtree,Arial,sans-serif;color:#141414;max-width:560px"><p>Hallo ${esc(name)},</p><p>hier ist die Rechnung zum Essenszuschuss 2027 für ${esc(company)}.</p>
<table style="width:100%;border-collapse:collapse">${row("Essen pro Monat", result.meals.toLocaleString("de-DE"))}${row("Zuschuss pro Essen", eur(inputs.subsidy))}${row("Eigenanteil pro Essen", eur(result.employee))}${row("Zuschuss gesamt", eur(result.cost))}${row("Pauschale Lohnsteuer (25 %)", eur(result.tax))}${row("Kosten pro Monat", eur(result.total))}</table>
<p><a href="${base}/memo?${memoQuery(inputs)}" style="color:#043020">Memo zum Ausdrucken öffnen</a></p>
${consents.length ? `<p>Ihr habt angekreuzt, dass wir uns melden dürfen. Das gilt erst nach eurer Bestätigung:</p><p><a href="${link}" style="background:#043020;color:#f9ffe9;padding:12px 20px;border-radius:999px;text-decoration:none">Ja, ihr dürft euch melden</a></p>` : ""}
<p style="color:#5f6b64;font-size:13px">Schätzung ohne Solidaritätszuschlag und Kirchensteuer, keine Steuerberatung. Diese Mail kommt von einem Prototyp aus einer Fallstudie, nicht von Bella&amp;Bona.${consents.length ? ` <a href="${link}&aus=1" style="color:#5f6b64">Abmelden</a>` : ""}</p></div>`;
  let status = "failed: no mail key";
  if (process.env.RESEND_API_KEY) {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: `Lunch-Rechner Fallstudie <${process.env.RESEND_FROM ?? "onboarding@resend.dev"}>`, to: [email], subject: `Essenszuschuss 2027: ${eur(result.total, 0)} im Monat`, html }) }).catch(() => null);
    status = r?.ok ? "sent" : `failed: ${r ? ((await r.json().catch(() => ({}))).message ?? r.status) : "mail service unreachable"}`.slice(0, 300);
  }
  await db().from("inbound").update({ followup_status: status }).eq("id", data.id);     // the sales task already exists, so a failed mail loses nothing
  return Response.json({ ok: true, mail: status === "sent" });
}
