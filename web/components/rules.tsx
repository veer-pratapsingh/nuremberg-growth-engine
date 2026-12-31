"use client";
import { TAX, eur, monthly, num, taxable, type Inputs } from "@/lib/subsidy";
import { NumberTicker } from "./number-ticker";
const cents = (n: number) => eur(n), whole = (n: number) => eur(Math.round(n), 0);

/** The payroll rule in three steps, each worked through with the visitor's own numbers. The cards stack while scrolling. */
export function Rules({ inputs: i }: { inputs: Inputs }) {
  const r = monthly(i), t = taxable(i.price, i.subsidy), counted = Math.min(i.days, TAX.days), end = Math.max(r.employee, TAX.lunch, 1) * 1.08;
  const CARDS = [
    { title: "Was zu versteuern ist", text: "4,70 € minus das, was Mitarbeitende selbst zahlen. Zahlen sie 4,70 € oder mehr, bleibt nichts übrig.", tone: "bg-pink-soft", show: (
      <div className="w-full"><p>Eigenanteil bei euch</p><p className="text-4xl font-medium tabular-nums text-brand"><NumberTicker value={r.employee} format={cents} /></p>
        <div aria-hidden className="relative mt-5 h-10 overflow-hidden rounded-xl bg-white"><span className="absolute inset-0 origin-left bg-pink transition-transform duration-300 ease-out" style={{ transform: `scaleX(${r.employee / end})` }} /><span className="absolute inset-y-0 w-0.5 bg-brand" style={{ left: `${(TAX.lunch / end) * 100}%` }} /></div>
        <p aria-hidden className="relative h-6 text-sm"><span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `clamp(2rem, ${(TAX.lunch / end) * 100}%, calc(100% - 2rem))` }}>4,70 €</span></p>
        <p className="mt-3 font-medium">{t ? <>Zu versteuern: {eur(t)} pro Essen</> : <>Nichts zu versteuern</>}</p></div>) },
    { title: "Was darauf anfällt", text: "25 % pauschale Lohnsteuer, wenn der Arbeitgeber sie übernimmt. Der Zuschuss ist dann frei von Sozialabgaben.", tone: "bg-lime-soft", show: (
      <div className="w-full"><p>Lohnsteuer bei euch im Monat</p><p className="text-6xl font-medium tabular-nums text-brand"><NumberTicker value={r.tax} format={whole} /></p>
        <p className="mt-4 tabular-nums">{num(r.meals)} Essen × {eur(t)} × 25 %</p></div>) },
    { title: "Wo Schluss ist", text: `7,80 € pro Tag, ein Essen pro Arbeitstag. Wir rechnen mit höchstens ${TAX.days} Tagen im Monat.`, tone: "bg-paper", show: (
      <div className="w-full"><p>Eure Bürotage</p>
        <div aria-hidden className="mt-3 grid max-w-72 grid-cols-5 gap-2">{Array.from({ length: 20 }, (_, d) => <span key={d} className={`aspect-square rounded-lg transition-colors duration-200 ${d < counted ? "bg-brand" : d < i.days ? "tax bg-pink" : "bg-white"}`} />)}</div>
        <p className="mt-4 font-medium">{i.days > TAX.days ? `${i.days} Tage, davon zählen ${TAX.days}` : `${i.days} ${i.days === 1 ? "Tag" : "Tage"}, alle zählen`}</p></div>) },
  ];
  return (
    <section id="regeln" className="bg-stone py-20 lg:py-28">
      <div className="wrap">
        <h2 className="head reveal mx-auto max-w-2xl text-center">So rechnet die Lohnbuchhaltung</h2>
        <ol className="mt-12 grid gap-6">{CARDS.map((c, n) => (
          <li key={c.title} className="stack grid items-center gap-8 rounded-[2rem] bg-white p-4 shadow-card md:grid-cols-2 lg:gap-14" style={{ "--n": n } as React.CSSProperties}>
            <div className={`flex min-h-72 items-center rounded-3xl p-6 sm:p-9 ${c.tone} ${n % 2 ? "md:order-last" : ""}`}>{c.show}</div>
            <div className="px-3 pb-5 md:px-6 md:pb-0"><h3 className="text-[1.75rem] font-medium text-brand lg:text-[2rem]">{c.title}</h3><p className="mt-3 max-w-[30rem] text-lg text-muted">{c.text}</p></div>
          </li>))}</ol>
        <p className="mx-auto mt-10 max-w-[44rem] text-center text-[0.95rem] text-muted">Schätzung ohne Solidaritätszuschlag und Kirchensteuer, keine Steuerberatung. Grundlage: BMF-Schreiben vom 11.12.2026, R 8.1 Abs. 7 Nr. 4 LStR, § 40 Abs. 2 EStG.</p>
      </div>
    </section>
  );
}
