"use client";
// After Magic UI's number-ticker: German format, starts at its value so nothing counts up on load, and stays still under reduced motion.
import { useEffect, useRef } from "react";
import { useReducedMotion, useSpring } from "motion/react";

export function NumberTicker({ value, format }: { value: number; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null), still = useReducedMotion(), spring = useSpring(value, { stiffness: 420, damping: 42 });
  useEffect(() => { if (still) spring.jump(value); else spring.set(value); }, [value, still, spring]);
  useEffect(() => spring.on("change", (n) => { if (ref.current) ref.current.textContent = format(n); }), [spring, format]);
  return <><span ref={ref} aria-hidden className="tabular-nums">{format(value)}</span><span className="sr-only">{format(value)}</span></>;
}
