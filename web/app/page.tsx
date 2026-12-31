import { Calculator } from "@/components/calculator";
import { Lift } from "@/components/elevator";

const FACTS = [["Rund 25 Gerichte", "jede Woche neu gemischt"], ["7,90 € bis 10,40 €", "pro Gericht, ihr legt den Zuschuss fest"], ["Jede Person bestellt selbst", "einzeln über die Plattform"], ["Mehrwegverpackung", "statt Einwegschalen"]];
const RULES = [["Was zu versteuern ist", "4,70 € minus das, was Mitarbeitende selbst zahlen. Zahlen sie 4,70 € oder mehr, bleibt nichts übrig."], ["Was darauf anfällt", "25 % pauschale Lohnsteuer, wenn der Arbeitgeber sie übernimmt. Der Zuschuss ist dann frei von Sozialabgaben."], ["Wo Schluss ist", "7,80 € pro Tag, ein Essen pro Arbeitstag. Wir rechnen mit höchstens 15 Tagen im Monat."]];

export default function Page() {
  return (
    <Calculator>
      <section className="wrap grid items-center gap-10 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:py-28">
        <Lift />
        <div>
          <h2 className="text-[clamp(1.9rem,3.4vw,3rem)] font-extrabold">Bella&amp;Bona kommt nach Nürnberg</h2>
          <p className="mt-4 max-w-[34rem] text-lg text-muted">Mittagessen bis ins Büro, ohne eigene Küche.</p>
          <dl className="mt-8 grid gap-x-10 sm:grid-cols-2">{FACTS.map(([a, b]) => <div key={a} className="border-t border-line py-5"><dt className="text-xl font-bold">{a}</dt><dd className="text-muted">{b}</dd></div>)}</dl>
        </div>
      </section>
      <section className="bg-white">
        <div className="wrap grid gap-10 py-20 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:py-28">
          <h2 className="text-[clamp(1.9rem,3.4vw,3rem)] font-extrabold">So rechnet die Lohnbuchhaltung</h2>
          <div>
            <dl>{RULES.map(([a, b]) => <div key={a} className="border-t border-line py-5"><dt className="text-lg font-bold">{a}</dt><dd className="mt-1 max-w-[38rem] text-muted">{b}</dd></div>)}</dl>
            <p className="mt-6 max-w-[38rem] text-[0.95rem] text-muted">Schätzung ohne Solidaritätszuschlag und Kirchensteuer, keine Steuerberatung. Grundlage: BMF-Schreiben vom 11.12.2026, R 8.1 Abs. 7 Nr. 4 LStR, § 40 Abs. 2 EStG.</p>
          </div>
        </div>
      </section>
      <footer className="on-dark bg-brand text-cream"><div className="wrap flex flex-wrap items-baseline justify-between gap-6 py-10"><p className="max-w-[40rem]">Prototyp aus einer Fallstudie. Kein Angebot von Bella&amp;Bona, die Seite wird nicht beworben.</p><p className="flex gap-6"><a className="underline underline-offset-4" href="/ops" target="_top">Team-Dashboard</a><a className="underline underline-offset-4" href="/datenschutz">Datenschutz</a></p></div></footer>
    </Calculator>
  );
}
