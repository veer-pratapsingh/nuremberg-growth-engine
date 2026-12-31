"use client";
import { TAX, eur, monthly, taxFree, type Inputs } from "@/lib/subsidy";
import { NumberTicker } from "./number-ticker";
const whole = (n: number) => eur(Math.round(n), 0);

/** Three subsidies with the visitor's own numbers. The bars share one scale, and a click moves the calculator to that subsidy. */
export function Compare({ inputs: i, onPick }: { inputs: Inputs; onPick: (n: number) => void }) {
  const rows = [...new Set([TAX.topup, taxFree(i.price), TAX.max])].map((s) => ({ s, ...monthly({ ...i, subsidy: s }) })), top = Math.max(...rows.map((r) => r.total), 1);
  return (
    <section id="vergleich" className="wrap py-20 lg:py-28">
      <h2 className="head reveal max-w-2xl">Drei Zuschüsse, gerechnet mit euren Zahlen</h2>
      <ul className="mt-10 grid gap-3">{rows.map((x) => { const on = Math.abs(x.s - i.subsidy) < 0.005; return (
        <li key={x.s} className={`reveal grid items-center gap-x-8 gap-y-4 rounded-[1.75rem] p-5 transition-colors duration-200 sm:p-7 lg:grid-cols-[13rem_minmax(0,1fr)_9.5rem] ${on ? "bg-lime-soft" : "bg-white"}`}>
          <div><p className="text-3xl font-medium tabular-nums text-brand">{eur(x.s)}</p><p className={on ? "text-brand" : "text-muted"}>{x.s === TAX.topup ? "der klassische Zuschuss" : x.s === TAX.max ? "das Maximum 2027" : "das Meiste ohne Lohnsteuer"}</p></div>
          <div>
            <div className="flex items-baseline justify-between gap-4"><p>Eigenanteil <b className="font-semibold tabular-nums">{eur(x.employee)}</b></p><p className="text-2xl font-medium tabular-nums text-brand"><NumberTicker value={x.total} format={whole} /></p></div>
            <div aria-hidden className={`relative mt-2 h-5 overflow-hidden rounded-full ${on ? "bg-white" : "bg-paper"}`}>
              <span className="tax absolute inset-0 origin-left bg-pink transition-transform duration-500 ease-out" style={{ transform: `scaleX(${x.total / top})` }} />
              <span className="absolute inset-0 origin-left bg-brand transition-transform duration-500 ease-out" style={{ transform: `scaleX(${x.cost / top})` }} /></div>
            <p className={`mt-2 text-[0.95rem] tabular-nums ${on ? "text-brand" : "text-muted"}`}>{x.tax ? <>{whole(x.cost)} Zuschuss und <span className="font-semibold text-ink">{whole(x.tax)} Lohnsteuer</span> im Monat</> : <>im Monat, ganz ohne Lohnsteuer</>}</p>
          </div>
          <button className={`btn btn-small lg:justify-self-end ${on ? "" : "btn-quiet"}`} aria-pressed={on} onClick={() => onPick(x.s)}>{on ? "Ausgewählt" : "Übernehmen"}<span className="sr-only">: {eur(x.s)} Zuschuss</span></button>
        </li>); })}</ul>
    </section>
  );
}
