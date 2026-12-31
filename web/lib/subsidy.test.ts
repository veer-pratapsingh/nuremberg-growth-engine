// node --test lib/subsidy.test.ts
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs";
import { monthly, taxable, taxFree, parseInputs, readNumber, DEFAULTS } from "./subsidy.ts";
const c = JSON.parse(readFileSync(new URL("../../config/subsidy_cases.json", import.meta.url), "utf8"));
test("official examples", () => { for (const x of c.official) assert.equal(taxable(x.price, x.subsidy, x.lunch), x.taxable, x.why); });
test("monthly cases", () => { for (const x of c.monthly) { const r = monthly(x); for (const k of Object.keys(r) as (keyof typeof r)[]) assert.equal(r[k], x[k], k); } });
test("tax-free edge", () => { assert.equal(taxFree(7.9), 3.2); assert.equal(taxable(9.2, taxFree(9.2)), 0); assert.ok(taxable(9.2, 4.6) > 0); });
test("inputs are bounded", () => { assert.ok(parseInputs(DEFAULTS)); assert.equal(parseInputs({ ...DEFAULTS, headcount: 1e9 }), null); assert.equal(parseInputs({ ...DEFAULTS, price: "x" }), null); assert.equal(parseInputs(null), null); });
test("typed numbers", () => { for (const [t, d, n] of [["137", 0, 137], ["1.200", 0, 1200], ["10.000", 0, 10000], ["12.5", 0, 13], ["62,4 %", 0, 62], ["9,20 €", 2, 9.2], ["9.25", 2, 9.25], ["9,", 2, 9], ["", 0, null], ["-5", 0, null], ["abc", 2, null], ["1.200 Personen", 0, 1200], ["9,20 Euro", 2, 9.2], ["12 Tage im Monat", 0, 12], ["1e5", 0, null], ["1,2,3", 2, null]] as const) assert.equal(readNumber(t, d), n, t); });
