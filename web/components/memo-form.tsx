"use client";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { eur, memoQuery, monthly, num, type Inputs } from "@/lib/subsidy";
import { CONSENTS } from "@/lib/consent";
const whole = (n: number) => eur(Math.round(n), 0);

/** The memo as it will arrive. It fills in while the visitor types. */
function Sheet({ inputs: i, firm }: { inputs: Inputs; firm: string }) {
  const r = monthly(i), rows = [["Personen", num(i.headcount)], ["Bürotage", String(i.days)], ["Teilnahme", `${num(i.share * 100)} %`], ["Preis pro Gericht", eur(i.price)], ["Zuschuss pro Essen", eur(i.subsidy)], ["Lohnsteuer", whole(r.tax)]];
  return (
    <div className="max-w-[23rem] rounded-xl bg-white p-6 text-ink shadow-card">
      <p className="text-lg font-semibold text-brand">Essenszuschuss 2027</p><p className="truncate text-muted">für {firm.trim() || "eure Firma"}</p>
      <dl className="mt-4 text-[0.95rem] tabular-nums">{rows.map(([a, b]) => <div key={a} className="flex justify-between gap-4 border-t border-line py-1.5"><dt>{a}</dt><dd className="font-semibold">{b}</dd></div>)}<div className="flex items-baseline justify-between gap-4 border-t-2 border-brand pt-3 text-xl font-semibold text-brand"><dt>Im Monat</dt><dd>{whole(r.total)}</dd></div></dl>
    </div>
  );
}

export function MemoForm({ inputs }: { inputs: Inputs }) {
  const [state, setState] = useState<"idle" | "busy" | "sent" | "saved">("idle"), [error, setError] = useState(""), [sent, setSent] = useState(inputs), [firm, setFirm] = useState(""), still = useReducedMotion();      // sent: the memo that was mailed, also after the sliders move on
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setState("busy"); setError(""); setSent(inputs); const f = new FormData(e.currentTarget), t = (k: string) => f.get(k);
    const r = await fetch("/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: t("name"), company: t("company"), email: t("email"), website: t("website"), ...JSON.parse(sessionStorage.getItem("herkunft") ?? "{}"), inputs, consents: { email: f.has("c_email"), ai_call: f.has("c_ai_call") } }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (r?.ok) setState(d.mail ? "sent" : "saved"); else { setError(d?.error ?? "Keine Verbindung. Bitte noch einmal versuchen."); setState("idle"); }
  }
  const done = state === "sent" || state === "saved";
  return (
    <section id="memo" className="px-3 pb-3 sm:px-5 sm:pb-5">
      <div className="mx-auto grid max-w-[84rem] gap-10 rounded-[2rem] bg-lime-soft p-6 text-brand sm:p-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16 lg:p-16">
        <div><h2 className="head reveal">{whole(monthly(inputs).total)} im Monat, schwarz auf weiß</h2><p className="mt-4 max-w-[26rem] text-lg">Eine Seite für eure Buchhaltung: Rechnung, Annahmen und Rechtsgrundlage.</p>
          <div className="mt-8 lg:min-h-[21rem]"><AnimatePresence initial={false}>{!done && <motion.div key="sheet" style={{ rotate: -1.5 }} exit={still ? { opacity: 0 } : { y: -140, x: 120, rotate: 8, opacity: 0, transition: { duration: 0.5, ease: [0.77, 0, 0.175, 1] } }}><Sheet inputs={inputs} firm={firm} /></motion.div>}</AnimatePresence></div>
          {!done && <a href="#rechner" className="mt-6 inline-block underline underline-offset-4">Zahlen ändern</a>}</div>
        <div aria-live="polite" className="self-center">
          {done ? (
            <div className="rise rounded-3xl bg-white p-7 sm:p-9">
              <svg viewBox="0 0 48 48" aria-hidden className="mb-5 size-12"><circle cx="24" cy="24" r="24" className="fill-lime" /><path d="m14 25 7 7 14-16" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" pathLength="1" className="tick stroke-brand" /></svg>
              <h3 className="text-[1.75rem] font-medium">{state === "sent" ? "Das Memo ist unterwegs." : "Gespeichert. Hier ist euer Memo."}</h3>
              <p className="mt-3">{state === "sent" ? "Schaut auch im Spam nach. Habt ihr Kontakt erlaubt, bestätigt das bitte in der Mail." : "Die Mail konnte dieser Prototyp nicht zustellen. Das Memo könnt ihr direkt öffnen."}</p>
              <a className="btn mt-6" href={`/memo?${memoQuery(sent)}`}>Memo öffnen</a>
            </div>
          ) : (
            <form onSubmit={submit} className="grid gap-4 rounded-3xl bg-cream p-5 sm:grid-cols-2 sm:p-8">
              {([["name", "Name", "name", "text"], ["company", "Firma", "organization", "text"], ["email", "E-Mail", "email", "email"]] as const).map(([k, l, ac, ty]) => <label key={k} className={`grid gap-1 font-medium ${k === "email" ? "sm:col-span-2" : ""}`}>{l}<input className="field font-normal" name={k} type={ty} autoComplete={ac} required maxLength={k === "email" ? 200 : 100} onChange={k === "company" ? (e) => setFirm(e.target.value) : undefined} /></label>)}
              <label className="hidden" aria-hidden>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
              <fieldset className="grid gap-3 sm:col-span-2"><legend className="mb-1 font-medium">Freiwillig, das Memo kommt auch ohne</legend>
                {Object.entries(CONSENTS).map(([k, v]) => <label key={k} className="flex gap-3 text-[0.95rem]"><input type="checkbox" name={`c_${k}`} className="mt-1 size-5 shrink-0 accent-brand" />{v}</label>)}
              </fieldset>
              {error && <p role="alert" className="font-medium text-bad sm:col-span-2">{error}</p>}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 sm:col-span-2"><button className="btn" disabled={state === "busy"}>{state === "busy" ? "Wird gesendet" : "Memo schicken"}</button><a href="/datenschutz" className="text-[0.95rem] underline underline-offset-4">Was mit euren Daten passiert</a></div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
