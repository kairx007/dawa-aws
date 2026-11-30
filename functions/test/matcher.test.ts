import { describe, expect, it } from "bun:test";
import { MatchItemSchema, type MatchItem } from "@ds/shared";
import { BrandIndex, brandNorm, similarity, type BrandEntry } from "../src/match-price/brandIndex.js";
import {
  buildScanItem,
  computeTotals,
  isConsistent,
  modelSaltKey,
  pickCheapestGeneric,
  resolveItem,
  type Generic,
} from "../src/match-price/matcher.js";

// Fictional test prices (paise per unit) — not real catalog data.
const BRANDS: BrandEntry[] = [
  { brand: "Glycomet SR 500", saltKey: "metformin:500#tab#mr", unitPaise: 470, source: "test" },
  { brand: "Glycomet SR 1000", saltKey: "metformin:1000#tab#mr", unitPaise: 800, source: "test" },
  { brand: "Glycomet-GP 1", saltKey: "glimepiride:1+metformin:500#tab#mr", unitPaise: 900, source: "test" },
  { brand: "Telma-AM", saltKey: "amlodipine:5+telmisartan:40#tab#ir", unitPaise: 1200, source: "test" },
  { brand: "Thyronorm 25 mcg", saltKey: "levothyroxine:0.025#tab#ir", unitPaise: 150, source: "test" },
  { brand: "Pan 40", saltKey: "pantoprazole:40#tab#dr", unitPaise: 1100, source: "test" },
];
const GENERICS: Record<string, Generic[]> = {
  "metformin:500#tab#mr": [
    { drugCode: "372", name: "Metformin SR 500", unitPaise: 108, packSize: 10 },
    { drugCode: "999", name: "Metformin SR 500 (pack 15)", unitPaise: 95, packSize: 15 },
  ],
  "amlodipine:5+telmisartan:40#tab#ir": [{ drugCode: "417", name: "Telmisartan 40 + Amlodipine 5", unitPaise: 166, packSize: 15 }],
  "levothyroxine:0.025#tab#ir": [{ drugCode: "1851", name: "Thyroxine 25 mcg", unitPaise: 42, packSize: 100 }],
  "pantoprazole:40#tab#dr": [{ drugCode: "212", name: "Pantoprazole 40", unitPaise: 125, packSize: 10 }],
  // Pan 40 is more expensive as a "generic" here, to test that savings never go negative.
  "aspirin:150#tab#dr": [{ drugCode: "5", name: "Aspirin 150", unitPaise: 52, packSize: 14 }],
};
const index = new BrandIndex(BRANDS);

const item = (over: Partial<MatchItem> = {}): MatchItem =>
  MatchItemSchema.parse({
    brandAsWritten: "Glycomet SR 500",
    brand: "Glycomet SR",
    salts: [{ name: "metformin", strengthMg: 500 }],
    form: "tab",
    release: "mr",
    dosesPerDay: 2,
    durationDays: 30,
    confidence: 0.9,
    ...over,
  });

/** Full pipeline against the fake catalog. */
const run = (i: MatchItem) => {
  const r = resolveItem(i, index);
  return buildScanItem(i, r, r.saltKey ? pickCheapestGeneric(GENERICS[r.saltKey] ?? []) : null);
};

describe("brandNorm / similarity", () => {
  it.each([
    ["Glycomet SR 500", "glycometsr"],
    ["Glycomet-GP 1", "glycometgp"],
    ["Thyronorm 25 mcg", "thyronorm"],
    ["Telma-AM 40/5", "telmaam"],
    ["Dr. Reddy's", "dr reddy's".replace(/[\s.]/g, "")],
  ])("%s → %s", (raw, expected) => expect(brandNorm(raw)).toBe(expected));
  it("similarity is 1 for equal strings and lower for typos", () => {
    expect(similarity("glycometsr", "glycometsr")).toBe(1);
    expect(similarity("glycometsr", "glycomtsr")).toBeGreaterThanOrEqual(0.85);
    expect(similarity("glycometsr", "telmaam")).toBeLessThan(0.5);
  });
});

describe("resolveItem", () => {
  it("exact brand → catalog saltKey, no confirmation", () => {
    const r = resolveItem(item(), index);
    expect(r).toMatchObject({ saltKey: "metformin:500#tab#mr", needsConfirmation: false });
  });
  it("trusts the catalog over a wrong model release", () => {
    expect(resolveItem(item({ release: "ir" }), index).saltKey).toBe("metformin:500#tab#mr");
  });
  it("picks the strength that matches what is written (SR 500 vs SR 1000)", () => {
    const r = resolveItem(item({ brandAsWritten: "Glycomet SR 1000", salts: [{ name: "metformin", strengthMg: 1000 }] }), index);
    expect(r.saltKey).toBe("metformin:1000#tab#mr");
  });
  it("ambiguous brand without strength → model fallback + confirm", () => {
    const r = resolveItem(item({ brandAsWritten: "Glycomet SR", salts: [] }), index);
    expect(r).toMatchObject({ saltKey: null, brand: null, needsConfirmation: true });
  });
  it("written strength contradicting the catalog is never forced onto it", () => {
    const r = resolveItem(item({ brand: "Pan", brandAsWritten: "Pan 20", salts: [{ name: "pantoprazole", strengthMg: 20 }], release: "dr" }), index);
    expect(r.brand).toBeNull();
    expect(r.saltKey).toBe("pantoprazole:20#tab#dr");
    expect(r.needsConfirmation).toBe(true);
  });
  it("fuzzy brand (typo) → catalog saltKey + confirm", () => {
    const r = resolveItem(item({ brand: "Glycomt SR", brandAsWritten: "Glycomt SR 500" }), index);
    expect(r).toMatchObject({ saltKey: "metformin:500#tab#mr", needsConfirmation: true });
  });
  it("unknown brand → saltKey from model salts + confirm", () => {
    const r = resolveItem(item({ brand: "Zorbex", brandAsWritten: "Zorbex 150", salts: [{ name: "Aspirin", strengthMg: 150 }], release: "dr" }), index);
    expect(r).toMatchObject({ saltKey: "aspirin:150#tab#dr", brand: null, needsConfirmation: true });
  });
  it("combination drug resolves to the full combo key", () => {
    expect(resolveItem(item({ brand: "Telma-AM", brandAsWritten: "Telma-AM 40/5", salts: [], release: "ir" }), index).saltKey).toBe(
      "amlodipine:5+telmisartan:40#tab#ir",
    );
  });
  it("mcg strength written on the brand matches mg in the catalog", () => {
    const r = resolveItem(item({ brand: "Thyronorm", brandAsWritten: "Thyronorm 25 mcg", salts: [{ name: "levothyroxine", strengthMg: 0.025 }], release: "ir" }), index);
    expect(r.saltKey).toBe("levothyroxine:0.025#tab#ir");
  });
  it("unknown strengths cannot build a key", () => {
    expect(modelSaltKey(item({ brand: "X", salts: [{ name: "metformin", strengthMg: null }] }))).toBeNull();
  });
  it("isConsistent rejects a model strength not in the entry", () => {
    const entry = BRANDS[0];
    if (!entry) throw new Error("fixture");
    expect(isConsistent(entry, item({ salts: [{ name: "metformin", strengthMg: 850 }] }))).toBe(false);
  });
});

describe("buildScanItem", () => {
  it("MATCHED with the cheapest exact generic and monthly saving", () => {
    const s = run(item());
    expect(s.status).toBe("MATCHED");
    expect(s.generic?.drugCode).toBe("999"); // 95 < 108
    expect(s.monthlySavingPaise).toBe((470 - 95) * 2 * 30);
    expect(s.needsConfirmation).toBe(false);
  });
  it("combination with a missing salt is NO_GENERIC, never a partial match", () => {
    const s = run(item({ brand: "Unknown Combo", brandAsWritten: "Unknown Combo", salts: [{ name: "telmisartan", strengthMg: 40 }], release: "ir" }));
    expect(s.saltKey).toBe("telmisartan:40#tab#ir");
    expect(s.status).toBe("NO_GENERIC");
    expect(s.generic).toBeNull();
  });
  it("no generic for the key → NO_GENERIC", () => {
    const s = run(item({ brand: "Glycomet SR 1000", brandAsWritten: "Glycomet SR 1000", salts: [{ name: "metformin", strengthMg: 1000 }] }));
    expect(s.status).toBe("NO_GENERIC");
  });
  it("unknown brand price → BRAND_PRICE_UNKNOWN but still shows the generic", () => {
    const s = run(item({ brand: "Zorbex", brandAsWritten: "Zorbex 150", salts: [{ name: "aspirin", strengthMg: 150 }], release: "dr" }));
    expect(s.status).toBe("BRAND_PRICE_UNKNOWN");
    expect(s.generic?.drugCode).toBe("5");
    expect(s.brandPrice).toBeNull();
    expect(s.monthlySavingPaise).toBe(0);
  });
  it("null dose assumes 1/day and needs confirmation", () => {
    const s = run(item({ dosesPerDay: null }));
    expect(s.monthlySavingPaise).toBe((470 - 95) * 30);
    expect(s.needsConfirmation).toBe(true);
  });
  it("SOS (0/day) saves nothing per month", () => {
    expect(run(item({ dosesPerDay: 0 })).monthlySavingPaise).toBe(0);
  });
  it("confidence < 0.75 needs confirmation", () => {
    expect(run(item({ confidence: 0.6 })).needsConfirmation).toBe(true);
    expect(run(item({ confidence: 0.75 })).needsConfirmation).toBe(false);
  });
  it("saving is never negative", () => {
    const pricier: BrandEntry[] = [{ brand: "Cheapo 40", saltKey: "pantoprazole:40#tab#dr", unitPaise: 50, source: "test" }];
    const i = item({ brand: "Cheapo", brandAsWritten: "Cheapo 40", salts: [{ name: "pantoprazole", strengthMg: 40 }], release: "dr" });
    const r = resolveItem(i, new BrandIndex(pricier));
    const s = buildScanItem(i, r, pickCheapestGeneric(GENERICS[r.saltKey ?? ""] ?? []));
    expect(s.status).toBe("MATCHED");
    expect(s.monthlySavingPaise).toBe(0);
  });
  it("confirmed items without brandAsWritten/confidence are accepted", () => {
    const confirmed = MatchItemSchema.parse({ brand: "Glycomet SR", salts: [{ name: "metformin", strengthMg: 500 }], form: "tab", release: "mr", dosesPerDay: 2 });
    expect(confirmed.confidence).toBe(1);
    expect(run(confirmed).status).toBe("MATCHED");
  });
});

describe("pickCheapestGeneric / computeTotals", () => {
  it("empty list → null", () => expect(pickCheapestGeneric([])).toBeNull());
  it("sums MATCHED items only, excludes SOS, yearly = monthly × 12", () => {
    const items = [
      run(item()), // MATCHED, 2/day
      run(item({ brand: "Pan", brandAsWritten: "Pan 40", salts: [{ name: "pantoprazole", strengthMg: 40 }], release: "dr", dosesPerDay: 1 })),
      run(item({ dosesPerDay: 0 })), // SOS excluded
      run(item({ brand: "Zorbex", brandAsWritten: "Zorbex 150", salts: [{ name: "aspirin", strengthMg: 150 }], release: "dr" })), // unknown price
    ];
    const t = computeTotals(items);
    const metformin = (470 - 95) * 2 * 30;
    const pan = (1100 - 125) * 30;
    expect(t.monthlySavingPaise).toBe(metformin + pan);
    expect(t.yearlySavingPaise).toBe((metformin + pan) * 12);
    expect(t.monthlyBrandPaise).toBe(470 * 60 + 1100 * 30);
    expect(t.monthlyGenericPaise).toBe(95 * 60 + 125 * 30);
    expect(Number.isInteger(t.monthlySavingPaise)).toBe(true);
  });
});
