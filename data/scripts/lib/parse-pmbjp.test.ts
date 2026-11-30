import { describe, expect, it } from "bun:test";
import { parseGenericName } from "./parse-pmbjp.ts";

const key = (raw: string): string => {
  const p = parseGenericName(raw);
  if (!p.ok) throw new Error(`unparsed: ${p.reason}`);
  return `${p.value.salts}#${p.value.form}#${p.value.release}`;
};

// Real generic names from the PMBJP product list (30 Nov 2026).
describe("parseGenericName: single salts", () => {
  it.each([
    ["Metformin Hydrochloride Tablets IP 500mg", "metformin:500#tab#ir"],
    ["Metformin Hydrochloride Prolonged release Tablets IP 500 mg", "metformin:500#tab#mr"],
    ["Metformin Hydrochloride Sustained Release Tablets IP 1000 mg", "metformin:1000#tab#mr"],
    ["Pantoprazole Gastro Resistant Tablets IP 40 mg", "pantoprazole:40#tab#dr"],
    ["Aspirin Gastro-resistant Tablets IP 150 mg", "aspirin:150#tab#dr"],
    ["Thyroxine Sodium Tablets IP 100 mcg", "levothyroxine:0.1#tab#ir"],
    ["Atorvastatin Tablets IP 10mg", "atorvastatin:10#tab#ir"],
    ["Pregabalin Capsules IP 75 mg", "pregabalin:75#cap#ir"],
    ["Glimepiride Tablets IP 2mg", "glimepiride:2#tab#ir"],
    ["Alfacalcidol Soft Gelatin Capsules 1 mcg", "alfacalcidol:0.001#cap#ir"],
  ])("%s", (raw, expected) => expect(key(raw)).toBe(expected));
});

describe("parseGenericName: combinations", () => {
  it.each([
    ["Telmisartan 40mg and Hydrochlorothiazide 12.5mg Tablets IP", "telmisartan:40;hydrochlorothiazide:12.5#tab#ir"],
    ["Amlodipine 5mg and Atenolol 50mg Tablets IP", "amlodipine:5;atenolol:50#tab#ir"],
    [
      "Chlorzoxazone 500mg, Diclofenac 50mg and Paracetamol 325mg Tablets",
      "chlorzoxazone:500;diclofenac:50;paracetamol:325#tab#ir",
    ],
    ["Metformin Hydrochloride Prolonged-release 500mg and Glimepiride 2mg Tablets IP", "metformin:500;glimepiride:2#tab#mr"],
    // Regression: release inside brackets must not be lost (was #ir).
    ["Metformin Hydrochloride 1000mg (Prolonged Release) and Glimepiride 2mg Tablets IP", "metformin:1000;glimepiride:2#tab#mr"],
    // Salts given inside brackets.
    ["Co-trimoxazole (Sulphamethoxazole 800mg and Trimethoprim 160mg) Tablet", "sulphamethoxazole:800;trimethoprim:160#tab#ir"],
  ])("%s", (raw, expected) => expect(key(raw)).toBe(expected));
});

describe("parseGenericName: refuses to guess", () => {
  it.each([
    ["Diclofenac Sodium Injection IP 25mg per ml", "concentration"],
    ["Paracetamol Paediatric Oral Suspension IP 125 mg per 5 ml", "concentration"],
    ["Clotrimazole Cream IP 1% w/w", "concentration"],
    ["Calamine Lotion IP", "no mg"],
    ["Polyvitamin Tablets NFI (Prophylactic)", "no mg"],
    ["Calcitriol Capsules IP 0.25mcg", "below 0.001 mg"],
  ])("%s", (raw, reason) => {
    const p = parseGenericName(raw);
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.reason).toContain(reason);
  });
});
