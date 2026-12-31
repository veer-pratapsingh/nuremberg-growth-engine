"use client";
// Look and growing thumb after Unlumen UI's slider, rebuilt on the same Radix primitive:
// the original hides the focused thumb from keyboard users and blocks scrolling on touch.
import * as S from "@radix-ui/react-slider";

type P = { label: string; value: number; min: number; max: number; step: number; show: string; onChange: (n: number) => void };
export function Slider({ label, value, min, max, step, show, onChange }: P) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4"><span className="text-[0.95rem]">{label}</span><output className="font-semibold tabular-nums">{show}</output></div>
      <S.Root className="relative flex h-8 touch-pan-y items-center select-none" value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)}>
        <S.Track className="relative h-1.5 grow rounded-full bg-brand/15"><S.Range className="absolute h-full rounded-full bg-brand" /></S.Track>
        <S.Thumb aria-label={label} aria-valuetext={show} className="block size-5 cursor-grab rounded-full bg-white shadow-knob transition-transform duration-150 ease-out active:scale-110 active:cursor-grabbing" />
      </S.Root>
    </div>
  );
}
