"use client";
// Look and growing thumb after Unlumen UI's slider, rebuilt on the same Radix primitive:
// the original hides the focused thumb from keyboard users and blocks scrolling on touch.
import * as S from "@radix-ui/react-slider";
import { NumberField } from "./number-field";
import { num } from "@/lib/subsidy";

type P = { label: string; value: number; min: number; max: number; step: number; digits?: number; unit?: string; note?: string; /** end of the track, when typing may go further */ reach?: number; /** finer step for the typed value */ fine?: number; onChange: (n: number) => void };
export function Slider({ label, value, min, max, step, digits = 0, unit, note, reach = max, fine = step, onChange }: P) {
  return (
    <div>
      <NumberField {...{ label, value, min, max, digits, unit, note, onChange }} step={fine} />
      <S.Root className="relative flex h-8 touch-pan-y items-center select-none" value={[Math.min(value, reach)]} min={min} max={reach} step={step} onValueChange={([v]) => onChange(Number(v.toFixed(digits)))}>
        <S.Track className="relative h-1.5 grow rounded-full bg-brand/15"><S.Range className="absolute h-full rounded-full bg-brand" /></S.Track>
        <S.Thumb aria-label={`${label}, Regler`} aria-valuetext={`${num(value, digits)}${unit ? ` ${unit}` : ""}`} className="block size-5 cursor-grab rounded-full bg-white shadow-knob transition-transform duration-150 ease-out active:scale-110 active:cursor-grabbing" />
      </S.Root>
    </div>
  );
}
