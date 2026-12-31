"use client";
import { useId, useState } from "react";
import { num, readNumber } from "@/lib/subsidy";

type P = { label: React.ReactNode; value: number; min: number; max: number; step: number; digits?: number; unit?: string; note?: string; big?: boolean; right?: boolean; onChange: (n: number) => void };
/** A number to type. Counts along while typing, keeps the last valid value otherwise, and says so when it had to correct. */
export function NumberField({ label, value, min, max, step, digits = 0, unit, note, big, right, onChange }: P) {
  const id = useId(), [text, setText] = useState<string | null>(null), [badAt, setBadAt] = useState<number | null>(null), show = (n: number) => num(n, digits);
  const bad = badAt === value;      // a hint about this value; it goes away when the value changes elsewhere
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  function type(t: string) { setText(t); const n = readNumber(t, digits), wrong = n === null ? t.trim() !== "" : n > max; setBadAt(wrong ? value : null); if (n !== null && !wrong && n >= min) onChange(n); }
  function leave() { if (text === null) return; const n = readNumber(text, digits); setText(null); if (n === null) return setBadAt(text.trim() ? value : null); setBadAt(clamp(n) !== n ? clamp(n) : null); onChange(clamp(n)); }
  function nudge(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") return e.currentTarget.blur();
    const d = e.key === "ArrowUp" ? step : e.key === "ArrowDown" ? -step : 0; if (!d) return;
    e.preventDefault(); const n = clamp(readNumber(show(value + d), digits)!); onChange(n); setText(show(n)); setBadAt(null);
  }
  const hint = bad ? `Möglich: ${show(min)} bis ${show(max)}${unit ? ` ${unit}` : ""}` : note;
  return (
    <div className={big ? (right ? "grid justify-items-end text-right" : "grid justify-items-start") : ""}>
      <div className={big ? "contents" : "flex items-center justify-between gap-3"}>
        <label htmlFor={id} className="text-[0.95rem]">{label}</label>
        <span className={`num ${big ? "num-big" : ""}`} data-bad={bad || undefined}>
          <input id={id} type="text" inputMode={digits ? "decimal" : "numeric"} autoComplete="off" value={text ?? show(value)} aria-invalid={bad || undefined} aria-describedby={hint ? `${id}-h` : undefined}
            onFocus={(e) => { setText(show(value)); e.currentTarget.select(); }} onClick={(e) => { const el = e.currentTarget; setTimeout(() => { if (el.value === show(value) && el.selectionStart === el.selectionEnd) el.select(); }); }}      /* a click can drop the selection afterwards, and typing would then insert into the old number */
            onChange={(e) => type(e.target.value)} onBlur={leave} onKeyDown={nudge} />{unit && <span aria-hidden>{unit}</span>}
        </span>
      </div>
      <p id={`${id}-h`} role="status" className={`text-sm ${bad ? "text-bad" : "text-muted"}`}>{hint}</p>
    </div>
  );
}
