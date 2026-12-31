"use client";
import { useState } from "react";
import { DEFAULTS, eur, memoQuery, monthly, taxFree, TAX, type Inputs } from "@/lib/subsidy";
import { CONSENTS } from "@/lib/consent";
import { MealBar } from "./meal-bar"; import { NumberTicker } from "./number-ticker"; import { Slider } from "./slider";

const whole = (n: number) => eur(Math.round(n), 0), count = (n: number) => Math.round(n).toLocaleString("de-DE");

export function Calculator({ children }: { children: React.ReactNode }) {
  const [i, setI] = useState<Inputs>(DEFAULTS), r = monthly(i);
  const set = (k: keyof Inputs) => (v: number) => setI((o) => { const n = { ...o, [k]: v }; return { ...n, subsidy: Math.min(n.subsidy, n.price) }; });
  const rows = [...new Set([TAX.topup, taxFree(i.price), TAX.max])].map((s) => ({ s, ...monthly({ ...i, subsidy: s }) }));
  return (
    <main>
      <section className="on-dark bg-brand text-cream">
        <div className="wrap grid items-center gap-8 py-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:py-12">
          <div>
            <h1 className="text-[clamp(2.5rem,4.4vw,3.6rem)] font-extrabold">Was kostet euch Team‑Lunch wirklich?</h1>
            <p className="mt-5 max-w-[26rem] text-lg text-cream/85">Zieht am Balken. Zuschuss und Lohnsteuer für 2027 rechnen sofort mit.</p>
            <a href="#memo" className="btn btn-lime mt-7">Ergebnis als Memo holen</a>
          </div>
          <div className="rounded-3xl bg-cream p-5 text-ink sm:p-7">
            <MealBar price={i.price} subsidy={i.subsidy} onChange={set("subsidy")} />
            <div className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
              <Slider label="Personen am Standort" value={i.headcount} min={10} max={1000} step={10} show={count(i.headcount)} onChange={set("headcount")} />
              <Slider label="Bürotage im Monat" value={i.days} min={1} max={20} step={1} show={String(i.days)} onChange={set("days")} />
              <Slider label="So viele essen mit" value={Math.round(i.share * 100)} min={10} max={100} step={5} show={`${Math.round(i.share * 100)} %`} onChange={(v) => set("share")(v / 100)} />
              <Slider label="Preis pro Gericht" value={i.price} min={7.9} max={10.4} step={0.1} show={eur(i.price)} onChange={(v) => set("price")(Math.round(v * 10) / 10)} />
            </div>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-2 border-t border-line pt-4">
              <p>Kosten im Monat<br /><b className="text-5xl font-extrabold tracking-tight text-brand"><NumberTicker value={r.total} format={whole} /></b></p>
              <p className="text-[0.95rem] text-muted">{count(r.meals)} Essen{i.days > TAX.days && `, höchstens ${TAX.days} pro Person`}<br />davon Lohnsteuer: <b className="text-ink tabular-nums">{eur(r.tax, 0)}</b></p>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap py-20 lg:py-28">
        <h2 className="max-w-2xl text-[clamp(1.9rem,3.4vw,3rem)] font-extrabold">Drei Zuschüsse, gerechnet mit euren Zahlen</h2>
        <div className="mt-10">
          <table className="w-full border-collapse text-left tabular-nums">
            <thead className="text-[0.95rem] text-muted"><tr>{["Zuschuss pro Essen", "Eigenanteil", "Zuschuss gesamt", "Lohnsteuer", "Kosten im Monat"].map((h, n) => <th key={h} scope="col" className={`py-3 font-medium ${n ? "text-right" : ""} ${n === 2 || n === 3 ? "max-sm:hidden" : ""}`}>{h}</th>)}</tr></thead>
            <tbody>{rows.map((x) => (
              <tr key={x.s} className="border-t border-line text-lg">
                <th scope="row" className="py-5 font-normal"><b className="text-2xl">{eur(x.s)}</b><span className="block text-[0.95rem] text-muted">{x.s === TAX.topup ? "der klassische Zuschuss" : x.s === TAX.max ? "das Maximum 2027" : "das Meiste ohne Lohnsteuer"}</span></th>
                <td className="text-right">{eur(x.employee)}</td><td className="text-right max-sm:hidden">{eur(x.cost, 0)}</td><td className="text-right max-sm:hidden">{eur(x.tax, 0)}</td><td className="text-right text-2xl font-bold">{eur(x.total, 0)}<span className="block text-sm font-normal text-muted sm:hidden">davon {eur(x.tax, 0)} Steuer</span></td>
              </tr>))}</tbody>
          </table>
        </div>
      </section>

      <Memo inputs={i} total={r.total} />
      {children}
    </main>
  );
}

function Memo({ inputs, total }: { inputs: Inputs; total: number }) {
  const [state, setState] = useState<"idle" | "busy" | "sent" | "saved">("idle"), [error, setError] = useState("");
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault(); setState("busy"); setError(""); const f = new FormData(e.currentTarget), t = (k: string) => f.get(k);
    const r = await fetch("/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: t("name"), company: t("company"), email: t("email"), website: t("website"), inputs: { ...inputs, headcount: Number(t("headcount")) }, consents: { email: f.has("c_email"), ai_call: f.has("c_ai_call") } }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (r?.ok) setState(d.mail ? "sent" : "saved"); else { setError(d?.error ?? "Keine Verbindung. Bitte noch einmal versuchen."); setState("idle"); }
  }
  const done = state === "sent" || state === "saved";
  return (
    <section id="memo" className="scroll-mt-4 bg-lime-soft text-brand">
      <div className="wrap grid gap-10 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:py-28">
        <div><h2 className="text-[clamp(1.9rem,3.4vw,3rem)] font-extrabold">{whole(total)} im Monat, schwarz auf weiß</h2><p className="mt-4 max-w-[26rem] text-lg">Eine Seite für eure Buchhaltung: Rechnung, Annahmen und Rechtsgrundlage.</p></div>
        <div aria-live="polite">
          {done ? (
            <div className="rounded-3xl bg-cream p-7">
              <h3 className="text-2xl font-bold">{state === "sent" ? "Das Memo ist unterwegs." : "Gespeichert. Hier ist euer Memo."}</h3>
              <p className="mt-3">{state === "sent" ? "Schaut auch im Spam nach. Habt ihr Kontakt erlaubt, bestätigt das bitte in der Mail." : "Die Mail konnte dieser Prototyp nicht zustellen. Das Memo könnt ihr direkt öffnen."}</p>
              <a className="btn mt-6" href={`/memo?${memoQuery(inputs)}`}>Memo öffnen</a>
            </div>
          ) : (
            <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
              {([["name", "Name", "name", "text"], ["company", "Firma", "organization", "text"], ["email", "E-Mail", "email", "email"]] as const).map(([k, l, ac, ty]) => <label key={k} className="grid gap-1 font-medium">{l}<input className="field font-normal" name={k} type={ty} autoComplete={ac} required maxLength={k === "email" ? 200 : 100} /></label>)}
              <label className="grid gap-1 font-medium">Personen am Standort<input key={inputs.headcount} className="field font-normal" name="headcount" type="number" min={10} max={2000} required defaultValue={inputs.headcount} /></label>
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
