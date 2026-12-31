"use client";
// The signature: one meal's price as a bar. The handle splits it between company and employee; the notch marks where tax begins.
import * as S from "@radix-ui/react-slider";
import { NumberField } from "./number-field";
import { LIMITS, TAX, eur, taxFree, taxable } from "@/lib/subsidy";

export function MealBar({ price, subsidy, onChange }: { price: number; subsidy: number; onChange: (n: number) => void }) {
  const free = taxFree(price), tax = taxable(price, subsidy), pc = (n: number) => `${(n / price) * 100}%`;
  return (
    <div>
      <div className="flex justify-between gap-4 text-[0.95rem]">
        <NumberField big label="Ihr zahlt pro Essen" value={subsidy} min={LIMITS.subsidy[0]} max={TAX.max} step={0.1} digits={2} unit="€" onChange={onChange} />
        <NumberField big right label="Mitarbeitende zahlen" value={price - subsidy} min={price - TAX.max} max={price} step={0.1} digits={2} unit="€" onChange={(v) => onChange(Math.round((price - v) * 100) / 100)} />
      </div>
      <S.Root className="relative mt-3 flex h-20 touch-pan-y items-center select-none" value={[subsidy]} min={0} max={price} step={0.05} onValueChange={([v]) => onChange(Math.min(TAX.max, Math.round(v * 100) / 100))}>
        <S.Track className="relative h-full grow overflow-hidden rounded-2xl bg-pink">
          <S.Range className="absolute h-full bg-lime" />
          {tax > 0 && <span aria-hidden className="absolute inset-y-0 bg-[repeating-linear-gradient(135deg,var(--color-brand)_0_2px,transparent_2px_9px)]" style={{ left: pc(free), right: pc(price - subsidy) }} />}
          <span aria-hidden className="absolute inset-y-0 w-0.5 bg-brand" style={{ left: pc(free) }} />
        </S.Track>
        <S.Thumb aria-label="Zuschuss pro Essen, Regler" aria-valuetext={`${eur(subsidy)}, davon ${eur(tax)} zu versteuern`} className="flex h-24 w-7 cursor-grab items-center justify-center rounded-xl bg-brand transition-transform duration-150 ease-out active:scale-105 active:cursor-grabbing"><span className="hint h-8 w-0.5 rounded bg-lime" /></S.Thumb>
      </S.Root>
      <p className="relative mt-3 h-6 text-sm"><span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `clamp(5.5rem, ${pc(free)}, calc(100% - 5.5rem))` }}>bis <b className="tabular-nums">{eur(free)}</b> ohne Lohnsteuer</span></p>
    </div>
  );
}
