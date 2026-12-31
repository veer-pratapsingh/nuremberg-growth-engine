"use client";
import { useEffect, useState } from "react";
import { DEFAULTS, eur, LIMITS, monthly, num, parseInputs, TAX, type Inputs } from "@/lib/subsidy";
import { Compare } from "./compare"; import { MealBar } from "./meal-bar"; import { MemoForm } from "./memo-form"; import { NumberTicker } from "./number-ticker"; import { Plate } from "./plate"; import { Rules } from "./rules"; import { SiteHeader } from "./site-header"; import { Slider } from "./slider";

const whole = (n: number) => eur(Math.round(n), 0), LINKS = [["rechner", "Rechner"], ["vergleich", "Vergleich"], ["regeln", "Steuerregeln"], ["nuernberg", "Nürnberg"]] as const;

export function Calculator({ children }: { children: React.ReactNode }) {
  const [i, setI] = useState<Inputs>(DEFAULTS), [guess, setGuess] = useState(false), r = monthly(i);
  // the numbers survive a visit to the memo or the privacy page
  useEffect(() => { try { const old = parseInputs(JSON.parse(sessionStorage.getItem("rechner") ?? "null")); if (old) setI(old); } catch {}
    const q = new URLSearchParams(location.search), n = Number(q.get("personen")); if (!q.has("f") && !q.has("utm_source")) return;
    sessionStorage.setItem("herkunft", JSON.stringify({ code: q.get("f"), source: [q.get("utm_source"), q.get("utm_content")].filter(Boolean).join(", ") }));
    if (n >= LIMITS.headcount[0] && n <= LIMITS.headcount[1]) { setI((o) => ({ ...o, headcount: Math.round(n) })); setGuess(true); }
  }, []);
  useEffect(() => { if (i !== DEFAULTS) sessionStorage.setItem("rechner", JSON.stringify(i)); }, [i]);
  const set = (k: keyof Inputs) => (v: number) => setI((o) => { const n = { ...o, [k]: v }; return { ...n, subsidy: Math.min(n.subsidy, n.price) }; });
  return (
    <><SiteHeader links={LINKS} result={whole(r.total)} />
    <main>
      <section id="rechner" className="px-3 pt-[4.75rem] sm:px-5">
        <div className="on-dark relative mx-auto grid max-w-[84rem] items-center gap-8 rounded-[2rem] bg-brand p-4 pt-9 text-cream sm:p-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-14 lg:py-7 lg:pl-14 lg:pr-7">
          <div className="px-2 lg:px-0 lg:pb-14">
            <h1 className="rise text-[clamp(2.5rem,4.3vw,3.75rem)] font-medium leading-[1.02]">Was kostet euch Team‑Lunch wirklich?</h1>
            <p className="rise mt-5 max-w-[26rem] text-lg text-cream/85" style={{ "--d": "70ms" } as React.CSSProperties}>Zahlen eintippen oder Regler ziehen. Zuschuss und Lohnsteuer für 2027 rechnen sofort mit.</p>
            <div className="rise mt-9 max-lg:hidden" style={{ "--d": "140ms" } as React.CSSProperties}><Plate price={i.price} subsidy={i.subsidy} /></div>
          </div>
          <div className="rise rounded-3xl bg-cream p-5 text-ink sm:p-7" style={{ "--d": "100ms" } as React.CSSProperties}>
            <MealBar price={i.price} subsidy={i.subsidy} onChange={set("subsidy")} />
            {guess && <p className="mt-4 rounded-lg bg-lime-soft px-3 py-2 text-[0.95rem]">Die Personenzahl ist unsere Schätzung für euren Standort. Bitte anpassen.</p>}
            <div className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
              <Slider label="Personen am Standort" value={i.headcount} min={LIMITS.headcount[0]} max={LIMITS.headcount[1]} reach={1000} step={10} fine={1} onChange={set("headcount")} />
              <Slider label="Bürotage im Monat" value={i.days} min={1} max={LIMITS.days[1]} step={1} note={i.days > TAX.days ? `Gerechnet wird mit ${TAX.days} Tagen, mehr braucht Nachweise.` : undefined} onChange={set("days")} />
              <Slider label="So viele essen mit" value={Math.round(i.share * 100)} min={10} max={100} step={5} fine={1} unit="%" onChange={(v) => set("share")(v / 100)} />
              <Slider label="Preis pro Gericht" value={i.price} min={LIMITS.price[0]} max={LIMITS.price[1]} step={0.1} digits={2} unit="€" onChange={set("price")} />
            </div>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-2 border-t border-line pt-4">
              <p id="summe">Kosten im Monat<br /><b className="text-5xl font-semibold tracking-tight text-brand"><NumberTicker value={r.total} format={whole} /></b></p>
              <dl className="grid grid-cols-[auto_auto] gap-x-4 text-[0.95rem] tabular-nums [&>dd]:text-right [&>dd]:font-semibold [&>dt]:text-muted"><dt>Essen</dt><dd>{num(r.meals)}</dd><dt>davon Lohnsteuer</dt><dd>{eur(r.tax, 0)}</dd><dt>Kosten im Jahr</dt><dd>{whole(r.total * 12)}</dd></dl>
            </div>
            <a href="#memo" className="btn mt-5 w-full">Ergebnis als Memo holen</a>
          </div>
          <a href="#vergleich" className="notch max-lg:hidden">Drei Zuschüsse vergleichen<svg viewBox="0 0 16 16" aria-hidden className="size-4"><path d="M8 2v11M3.5 8.5 8 13l4.5-4.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg></a>
        </div>
      </section>
      <Compare inputs={i} onPick={set("subsidy")} />
      <Rules inputs={i} />
      {children}
      <MemoForm inputs={i} />
    </main></>
  );
}
