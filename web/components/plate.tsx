// One meal, seen from above. The ring shows who pays which part; the plate turns along with the handle.
export function Plate({ price, subsidy }: { price: number; subsidy: number }) {
  const you = subsidy / price, R = 47, C = 2 * Math.PI * R;
  return (
    <div className="flex items-center gap-6" aria-hidden>
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90"><circle cx="50" cy="50" r={R} fill="none" strokeWidth="5" className="stroke-pink" /><circle cx="50" cy="50" r={R} fill="none" strokeWidth="5" className="stroke-lime transition-[stroke-dashoffset] duration-300 ease-out" strokeDasharray={C} strokeDashoffset={C * (1 - you)} /></svg>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/food/teller.webp" alt="" width={320} height={320} className="absolute inset-[9%] size-[82%] rounded-full object-cover transition-transform duration-500 ease-out" style={{ transform: `rotate(${Math.round(you * 140)}deg)` }} />
      </div>
      <dl className="grid gap-3 tabular-nums"><div><dt className="flex items-center gap-2 text-cream/80"><i className="size-3 rounded-full bg-lime" />Ihr</dt><dd className="text-2xl font-medium">{Math.round(you * 100)} %</dd></div><div><dt className="flex items-center gap-2 text-cream/80"><i className="size-3 rounded-full bg-pink" />Mitarbeitende</dt><dd className="text-2xl font-medium">{100 - Math.round(you * 100)} %</dd></div></dl>
    </div>
  );
}
