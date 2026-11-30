import { describe, expect, it } from "bun:test";
import {
  buildSaltKey,
  canonicalForm,
  canonicalRelease,
  normaliseBrand,
  normaliseSaltName,
  parseSaltList,
  toMg,
} from "../src/saltKey.js";

describe("buildSaltKey: DATA_MODEL.md examples", () => {
  it("Glycomet SR 500 → metformin:500#tab#mr", () => {
    expect(buildSaltKey({ salts: [{ name: "Metformin Hydrochloride", strength: 500 }], form: "Tablet", release: "SR" })).toBe(
      "metformin:500#tab#mr",
    );
  });
  it("Glycomet-GP 1 → glimepiride:1+metformin:500#tab#mr", () => {
    expect(
      buildSaltKey({
        salts: [
          { name: "Metformin HCl", strength: 500 },
          { name: "Glimepiride", strength: 1 },
        ],
        form: "tab",
        release: "PR",
      }),
    ).toBe("glimepiride:1+metformin:500#tab#mr");
  });
  it("Telma-AM → amlodipine:5+telmisartan:40#tab#ir", () => {
    expect(
      buildSaltKey({
        salts: [
          { name: "Telmisartan", strength: 40 },
          { name: "Amlodipine Besylate", strength: 5 },
        ],
        form: "Tablets",
      }),
    ).toBe("amlodipine:5+telmisartan:40#tab#ir");
  });
  it("Thyronorm 25 mcg → levothyroxine:0.025#tab#ir", () => {
    expect(
      buildSaltKey({ salts: [{ name: "Levothyroxine Sodium", strength: 25, unit: "mcg" }], form: "tablet ip" }),
    ).toBe("levothyroxine:0.025#tab#ir");
  });
  it("Pan 40 → pantoprazole:40#tab#dr", () => {
    expect(
      buildSaltKey({ salts: [{ name: "Pantoprazole Sodium", strength: 40 }], form: "Tablet", release: "Gastro-resistant" }),
    ).toBe("pantoprazole:40#tab#dr");
  });
});

describe("buildSaltKey: edge cases", () => {
  it("salt order in input does not matter", () => {
    const a = buildSaltKey({ salts: [{ name: "b", strength: 1 }, { name: "a", strength: 2 }], form: "tab" });
    const b = buildSaltKey({ salts: [{ name: "a", strength: 2 }, { name: "b", strength: 1 }], form: "tab" });
    expect(a).toBe(b);
    expect(a).toBe("a:2+b:1#tab#ir");
  });
  it("µg and g units convert to mg", () => {
    expect(buildSaltKey({ salts: [{ name: "Vitamin B12", strength: 1500, unit: "µg" }], form: "tab" })).toBe(
      "cyanocobalamin:1.5#tab#ir",
    );
    expect(buildSaltKey({ salts: [{ name: "Paracetamol", strength: 1, unit: "g" }], form: "inj" })).toBe(
      "paracetamol:1000#inj#ir",
    );
  });
  it("misspelt glimepride is aliased", () => {
    expect(buildSaltKey({ salts: [{ name: "Glimepride", strength: 2 }], form: "tab" })).toBe("glimepiride:2#tab#ir");
  });
  it("different strengths give different keys", () => {
    const k1 = buildSaltKey({ salts: [{ name: "metformin", strength: 500 }], form: "tab", release: "sr" });
    const k2 = buildSaltKey({ salts: [{ name: "metformin", strength: 1000 }], form: "tab", release: "sr" });
    expect(k1).not.toBe(k2);
  });
  it("IR and SR of the same salt never share a key", () => {
    const ir = buildSaltKey({ salts: [{ name: "metformin", strength: 500 }], form: "tab" });
    const mr = buildSaltKey({ salts: [{ name: "metformin", strength: 500 }], form: "tab", release: "ER" });
    expect(ir).not.toBe(mr);
  });
  it("rejects empty salts and non-positive strengths", () => {
    expect(() => buildSaltKey({ salts: [], form: "tab" })).toThrow();
    expect(() => buildSaltKey({ salts: [{ name: "x", strength: 0 }], form: "tab" })).toThrow();
    expect(() => buildSaltKey({ salts: [{ name: "  ", strength: 5 }], form: "tab" })).toThrow();
  });
});

describe("normaliseSaltName", () => {
  const cases: Array<[string, string]> = [
    ["Metformin Hydrochloride", "metformin"],
    ["METFORMIN HCL", "metformin"],
    ["Acetaminophen", "paracetamol"],
    ["Amlodipine Besilate", "amlodipine"],
    ["Atorvastatin Calcium", "atorvastatin"],
    ["Rosuvastatin Calcium", "rosuvastatin"],
    ["Metoprolol Succinate", "metoprolol"],
    ["Losartan Potassium", "losartan"],
    ["Paracetamol IP", "paracetamol"],
    ["Sodium Bicarbonate", "sodium bicarbonate"],
    ["Potassium Chloride", "potassium chloride"],
    ["Calcium Carbonate", "calcium carbonate"],
    ["  Telmisartan  ", "telmisartan"],
  ];
  for (const [raw, expected] of cases) {
    it(`${raw} → ${expected}`, () => expect(normaliseSaltName(raw)).toBe(expected));
  }
});

describe("toMg", () => {
  it("converts and rounds to 3 decimals", () => {
    expect(toMg(500)).toBe(500);
    expect(toMg(25, "mcg")).toBe(0.025);
    expect(toMg(12.5, "ug")).toBe(0.013);
    expect(toMg(0.5, "g")).toBe(500);
  });
  it("rejects invalid values", () => {
    expect(() => toMg(-1)).toThrow();
    expect(() => toMg(Number.NaN)).toThrow();
  });
});

describe("canonicalForm", () => {
  const cases: Array<[string, string]> = [
    ["Tablet", "tab"],
    ["Tablets IP", "tab"],
    ["Capsule", "cap"],
    ["Oral Suspension", "syr"],
    ["Syrup", "syr"],
    ["Injection", "inj"],
    ["Vial", "inj"],
    ["Ointment", "oint"],
    ["Cream", "cream"],
    ["Eye Drops", "drops"],
    ["Rotacaps", "inhaler"],
    ["Gel", "other"],
    ["cap", "cap"],
  ];
  for (const [raw, expected] of cases) {
    it(`${raw} → ${expected}`, () => expect(canonicalForm(raw)).toBe(expected as ReturnType<typeof canonicalForm>));
  }
});

describe("canonicalRelease", () => {
  const cases: Array<[string, string]> = [
    ["SR", "mr"],
    ["ER", "mr"],
    ["XR", "mr"],
    ["CR", "mr"],
    ["Prolonged Release", "mr"],
    ["Extended-release", "mr"],
    ["Sustained Release", "mr"],
    ["EC", "dr"],
    ["DR", "dr"],
    ["Enteric Coated", "dr"],
    ["Gastro-resistant", "dr"],
    ["", "ir"],
    ["Film coated", "ir"],
  ];
  for (const [raw, expected] of cases) {
    it(`${JSON.stringify(raw)} → ${expected}`, () =>
      expect(canonicalRelease(raw)).toBe(expected as ReturnType<typeof canonicalRelease>));
  }
  it("reads release from a full PMBJP product name", () => {
    expect(canonicalRelease("Metformin Hydrochloride Prolonged Release Tablets IP 500 mg")).toBe("mr");
  });
});

describe("parseSaltList", () => {
  it("parses ; and + separated CSV salts", () => {
    expect(parseSaltList("metformin:500;glimepiride:1")).toEqual([
      { name: "metformin", strength: 500, unit: "mg" },
      { name: "glimepiride", strength: 1, unit: "mg" },
    ]);
    expect(parseSaltList("levothyroxine:0.025")).toEqual([{ name: "levothyroxine", strength: 0.025, unit: "mg" }]);
    expect(parseSaltList("a:1+b:2")).toHaveLength(2);
  });
  it("rejects malformed entries", () => {
    expect(() => parseSaltList("")).toThrow();
    expect(() => parseSaltList("metformin")).toThrow();
    expect(() => parseSaltList("metformin:abc")).toThrow();
  });
});

describe("normaliseBrand", () => {
  it("lowercases and collapses punctuation", () => {
    expect(normaliseBrand("Glycomet-GP 1")).toBe("glycomet gp 1");
    expect(normaliseBrand("  Telma AM ")).toBe("telma am");
  });
});
