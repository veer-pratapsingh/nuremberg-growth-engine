// 2027 meal subsidy, R 8.1 Abs. 7 Nr. 4 LStR. Twin of engine/common/subsidy.py; both are tested against config/subsidy_cases.json.
export const TAX = { lunch: 4.7, topup: 3.1, max: 7.8, rate: 0.25, days: 15 };
export type Inputs = { headcount: number; days: number; share: number; price: number; subsidy: number };
export const DEFAULTS: Inputs = { headcount: 120, days: 12, share: 0.6, price: 9.2, subsidy: 3.1 };
export const LIMITS: Record<keyof Inputs, [number, number]> = { headcount: [10, 10000], days: [1, 20], share: [0.1, 1], price: [7.9, 10.4], subsidy: [0, 7.8] };
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Benefit per meal: lunch value minus what the employee pays, never more than the subsidy. */
export const taxable = (price: number, subsidy: number, lunch = TAX.lunch) => r2(Math.min(subsidy, Math.max(0, lunch - (price - subsidy))));
/** Highest subsidy that leaves nothing to tax at this price. */
export const taxFree = (price: number) => r2(Math.min(TAX.max, price - TAX.lunch));

export function monthly(i: Inputs) {
  const s = Math.min(i.subsidy, TAX.max, i.price);
  const meals = Math.round(i.headcount * Math.min(i.days, TAX.days) * i.share);
  const cost = r2(meals * s), tax = r2(meals * taxable(i.price, s) * TAX.rate);
  return { meals, cost, tax, total: r2(cost + tax), employee: r2(i.price - s) };
}
export function parseInputs(x: unknown): Inputs | null {
  const o = (x ?? {}) as Record<string, unknown>, out = {} as Inputs;
  for (const k of Object.keys(LIMITS) as (keyof Inputs)[]) {
    const n = Number(o[k]); if (!Number.isFinite(n) || n < LIMITS[k][0] || n > LIMITS[k][1]) return null;
    out[k] = n;
  }
  return out;
}
export const eur = (n: number, d = 2) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: d, maximumFractionDigits: d });
export const num = (n: number, d = 0) => n.toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
/** What people type in Germany: "1.200", "9,20", "9.20", "60 %", "1.200 Personen". Null when it is not a number. */
export function readNumber(t: string, digits = 0): number | null {
  let s = t.replace(/(\s*[\p{L}.%€]+)+$/u, (x) => (/\p{L}|%|€/u.test(x) ? "" : x)).replace(/[\s€%]/g, ""); if (s.includes(",")) s = s.replaceAll(".", "").replace(",", "."); else if (!digits) s = s.replace(/\.(?=\d{3}(\D|$))/g, "");
  return /^\d+\.?\d*$/.test(s) ? Number(Number(s).toFixed(digits)) : null;
}
export const memoQuery = (i: Inputs) => new URLSearchParams(Object.entries(i).map(([k, v]) => [k, String(v)])).toString();
