import { Calculator } from "@/components/calculator";
import { Lift } from "@/components/elevator";

const FACTS = [["Rund 25 Gerichte", "jede Woche neu gemischt"], ["7,90 € bis 10,40 €", "pro Gericht, ihr legt den Zuschuss fest"], ["Jede Person bestellt selbst", "einzeln über die Plattform"], ["Mehrwegverpackung", "statt Einwegschalen"]];
const FOOD = ["pastasalat", "nudelsuppe", "brokkoli", "salat", "tomatenpasta", "gemuese", "nudelbowl", "pasta", "spinat"];

export default function Page() {
  return (<>
    <Calculator>
      <section id="nuernberg" className="py-20 lg:py-28">
        <div className="wrap grid items-center gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14">
          <div>
            <h2 className="head reveal">Bella&amp;Bona kommt nach Nürnberg</h2>
            <p className="mt-4 max-w-[34rem] text-lg text-muted">Mittagessen bis ins Büro, ohne eigene Küche.</p>
            <dl className="mt-8 grid gap-3 sm:grid-cols-2">{FACTS.map(([a, b]) => <div key={a} className="reveal rounded-3xl bg-white p-6"><dt className="text-xl font-medium text-brand">{a}</dt><dd className="mt-1 text-muted">{b}</dd></div>)}</dl>
          </div>
          <div className="reveal rounded-[2rem] bg-white p-6 max-lg:max-w-md"><Lift /></div>
        </div>
        <div className="belt mt-14" aria-hidden>{[0, 1].map((n) => <ul key={n} className="flex shrink-0 gap-4 pr-4">{FOOD.map((f) => <li key={f} className="shrink-0">{
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/food/${f}.webp`} alt="" width={224} height={256} loading="lazy" className="h-64 w-56 rounded-3xl object-cover" />}</li>)}</ul>)}</div>
        <p className="wrap mt-4 text-sm text-muted">Beispielbilder, keine Gerichte von Bella&amp;Bona.</p>
      </section>
    </Calculator>
    <footer className="px-3 pb-3 sm:px-5 sm:pb-5"><div className="on-dark mx-auto grid max-w-[84rem] gap-10 rounded-[2rem] bg-brand p-8 text-cream sm:p-12 lg:grid-cols-[minmax(0,1fr)_auto] lg:p-16">
      <div><p className="text-3xl font-medium">Prototyp aus einer Fallstudie</p><p className="mt-3 max-w-[36rem] text-cream/85">Kein Angebot von Bella&amp;Bona, die Seite wird nicht beworben. Fotos: gemeinfrei (CC0) über StockSnap und Rawpixel.</p></div>
      <p className="flex flex-wrap gap-x-7 gap-y-3 self-end"><a className="underline underline-offset-4" href="/ops" target="_top">Team-Dashboard</a><a className="underline underline-offset-4" href="/datenschutz">Datenschutz</a></p></div></footer>
  </>);
}
