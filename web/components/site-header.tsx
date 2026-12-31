"use client";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";

/** Floats over the page. Once the visitor scrolls it gets a white pill to sit on, and it carries the result while the big total is out of sight. */
export function SiteHeader({ links = [], result }: { links?: readonly (readonly [string, string])[]; result?: string }) {
  const [moved, setMoved] = useState(false), [at, setAt] = useState(""), [away, setAway] = useState(false), still = useReducedMotion();
  useEffect(() => { const go = () => setMoved(scrollY > 16); go(); addEventListener("scroll", go, { passive: true }); return () => removeEventListener("scroll", go); }, []);
  useEffect(() => {
    const seen = new IntersectionObserver((all) => all.forEach((e) => e.isIntersecting && setAt(e.target.id)), { rootMargin: "-40% 0px -55% 0px" });
    [...links.map(([id]) => id), "memo"].forEach((id) => { const el = document.getElementById(id); if (el) seen.observe(el); }); return () => seen.disconnect();
  }, [links]);
  useEffect(() => { const el = document.getElementById("summe"); if (!el) return; const seen = new IntersectionObserver(([e]) => setAway(!e.isIntersecting)); seen.observe(el); return () => seen.disconnect(); }, []);
  return (
    <header className="no-print fixed inset-x-0 top-0 z-50 px-3 pt-3 sm:px-5">
      <div className="relative mx-auto flex h-14 max-w-[76rem] items-center justify-between gap-3 pl-5 pr-2">
        <span aria-hidden className={`absolute inset-0 rounded-full bg-white/95 shadow-float backdrop-blur-md transition-[opacity,transform] duration-300 ease-out ${moved ? "" : "scale-x-[1.02] opacity-0"}`} />
        <a href="/" className="relative flex items-baseline gap-2 text-xl max-sm:flex-col max-sm:items-start max-sm:gap-0 max-sm:text-lg max-sm:leading-5 font-semibold tracking-tight text-brand">Bella&amp;Bona <span className="text-sm font-medium tracking-normal text-muted max-sm:text-xs">Fallstudie</span></a>
        {!!links.length && <nav aria-label="Seite" className="relative flex max-lg:hidden">{links.map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={at === id ? "location" : undefined} className="relative rounded-full px-4 py-2 font-medium">
            {at === id && <motion.span aria-hidden layoutId="here" className="absolute inset-0 rounded-full bg-lime-soft" transition={still ? { duration: 0 } : { type: "spring", duration: 0.45, bounce: 0.12 }} />}<span className="relative">{label}</span></a>))}</nav>}
        <div className="relative flex items-center gap-2">
          {result && <a href="#rechner" tabIndex={away ? undefined : -1} aria-hidden={!away} className={`rounded-full px-3 py-2 font-semibold tabular-nums text-brand transition-[opacity,transform] duration-200 ease-out ${away ? "" : "pointer-events-none translate-y-1 opacity-0"}`}>{result}<span className="font-normal text-muted max-sm:hidden"> im Monat</span></a>}
          {result ? <a href="#memo" className="btn btn-small">Memo holen</a> : <a href="/" className="btn btn-small">Zum Rechner</a>}
        </div>
      </div>
    </header>
  );
}
