import { Suspense } from "react";
import { eur, monthly, parseInputs } from "@/lib/subsidy";
import { SiteHeader } from "@/components/site-header";
import { Print } from "@/components/print";

async function Body({ params }: { params: Promise<Record<string, string>> }) {
  const i = parseInputs(await params); if (!i) return <p>Der Link ist unvollständig. <a className="underline" href="/">Zum Rechner</a></p>;
  const r = monthly(i), rows: [string, string][] = [["Personen am Standort", i.headcount.toLocaleString("de-DE")], ["Bürotage im Monat", String(i.days)], ["Essen mit", `${Math.round(i.share * 100)} %`], ["Preis pro Gericht", eur(i.price)], ["Zuschuss pro Essen", eur(i.subsidy)], ["Eigenanteil pro Essen", eur(r.employee)], ["Essen pro Monat", r.meals.toLocaleString("de-DE")], ["Zuschuss gesamt", eur(r.cost)], ["Pauschale Lohnsteuer, 25 %", eur(r.tax)]];
  return (<>
    <h1 className="head">Essenszuschuss 2027: {eur(r.total, 0)} im Monat</h1>
    <table className="mt-8 w-full tabular-nums"><tbody>{rows.map(([a, b]) => <tr key={a} className="border-t border-line"><th scope="row" className="py-2.5 text-left font-normal">{a}</th><td className="text-right font-semibold">{b}</td></tr>)}<tr className="border-t-2 border-brand text-xl"><th scope="row" className="py-3 text-left">Kosten pro Monat</th><td className="text-right font-bold">{eur(r.total)}</td></tr><tr className="border-t border-line"><th scope="row" className="py-2.5 text-left font-normal">Kosten in 12 Monaten</th><td className="text-right font-semibold">{eur(r.total * 12)}</td></tr></tbody></table>
    <p className="mt-8">Zu versteuern ist pro Essen der Sachbezugswert von 4,70 € abzüglich Eigenanteil, höchstens der Zuschuss. Darauf fallen 25 % pauschale Lohnsteuer an. Angesetzt sind höchstens 15 bezuschusste Essen pro Person und Monat.</p>
    <p className="mt-4 text-[0.95rem] text-muted">Grundlage: BMF-Schreiben vom 11.12.2026, R 8.1 Abs. 7 Nr. 4 LStR, H 8.1 (7) LStH, § 40 Abs. 2 Satz 1 Nr. 1 EStG. Schätzung ohne Solidaritätszuschlag und Kirchensteuer, keine Steuerberatung. Prototyp aus einer Fallstudie.</p>
    <Print />
  </>);
}
export default function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  return <><SiteHeader /><main className="wrap max-w-3xl pb-20 pt-32 print:pt-0"><Suspense fallback={<p>Memo wird geladen</p>}><Body params={searchParams} /></Suspense></main></>;
}
