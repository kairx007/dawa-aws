import { describe, expect, it } from "bun:test";
import { DISCLAIMER, LANGS, type ScanItem, type ScanResult } from "@ds/shared";
import { TEMPLATES, audioLang, speechText, summaryText } from "../src/speak/templates.js";
import { parseRequest, toResponse } from "../src/scan-start/handler.js";

const generic = { drugCode: "372", name: "Metformin SR 500", unitPaise: 108, packSize: 10 };
const scanItem = (over: Partial<ScanItem> = {}): ScanItem => ({
  input: { brandAsWritten: "Glycomet SR 500", brand: "Glycomet SR", salts: [{ name: "metformin", strengthMg: 500 }], form: "tab", release: "mr", dosesPerDay: 2, durationDays: null, confidence: 0.9 },
  status: "MATCHED",
  saltKey: "metformin:500#tab#mr",
  brandPrice: { unitPaise: 470, source: "test" },
  generic,
  monthlySavingPaise: 115500,
  needsConfirmation: false,
  ...over,
});
const result = (over: Partial<ScanResult> = {}): ScanResult => ({
  scanId: "01TEST",
  lang: "hi",
  items: [scanItem()],
  totals: { monthlyBrandPaise: 139000, monthlyGenericPaise: 23500, monthlySavingPaise: 115500, yearlySavingPaise: 1386000 },
  disclaimer: DISCLAIMER,
  ...over,
});
const noSavings = { monthlyBrandPaise: 0, monthlyGenericPaise: 0, monthlySavingPaise: 0, yearlySavingPaise: 0 };

describe("summaryText", () => {
  it("Hindi with Indian-grouped ₹ amounts (API_CONTRACT example)", () => {
    expect(summaryText(result())).toBe(
      "आप हर महीने लगभग ₹1,155 और साल में ₹13,860 बचा सकते हैं। दवा बदलने से पहले अपने डॉक्टर या फार्मासिस्ट से पूछें।",
    );
  });
  it("rounds 'about' amounts to whole rupees", () => {
    const r = result({ totals: { ...result().totals, monthlySavingPaise: 115550, yearlySavingPaise: 1386600 } });
    expect(summaryText(r)).toContain("₹1,156");
  });
  it("every language has a template, contains the amounts and its disclaimer", () => {
    for (const lang of LANGS) {
      const text = summaryText(result({ lang }));
      expect(text).toContain("₹1,155");
      expect(text).toContain("₹13,860");
      expect(text).toContain(TEMPLATES[lang].disclaimer);
    }
  });
  it("no savings but generics found → options sentence", () => {
    const r = result({ items: [scanItem({ status: "BRAND_PRICE_UNKNOWN", brandPrice: null, monthlySavingPaise: 0 })], totals: noSavings });
    expect(summaryText(r)).toStartWith("आपकी 1 दवाओं के लिए जन औषधि विकल्प मिले हैं।");
  });
  it("nothing matched → none sentence, still with disclaimer", () => {
    const r = result({ lang: "en", items: [scanItem({ status: "NO_GENERIC", generic: null, monthlySavingPaise: 0 })], totals: noSavings });
    expect(summaryText(r)).toBe(`${TEMPLATES.en.none} ${TEMPLATES.en.disclaimer}`);
  });
});

describe("speechText / audioLang", () => {
  it("speaks amounts as words, not ₹ symbols", () => {
    const s = speechText(result());
    expect(s).toContain("1,155 रुपये");
    expect(s).not.toContain("₹");
  });
  it("only hi and en get their own audio; others fall back to Hindi", () => {
    expect(audioLang("en")).toBe("en");
    expect(audioLang("hi")).toBe("hi");
    for (const l of ["mr", "ta", "te", "bn"] as const) expect(audioLang(l)).toBe("hi");
    expect(speechText(result({ lang: "ta" }))).toContain("रुपये");
    expect(speechText(result({ lang: "en" }))).toContain("1,155 rupees");
  });
});

describe("scan-start parseRequest", () => {
  it("accepts the photo flow and defaults lang to hi", () => {
    const r = parseRequest(JSON.stringify({ key: "rx-images/abc.jpg", pin: "400076" }));
    expect(r).toEqual({ ok: true, input: { key: "rx-images/abc.jpg", pin: "400076", lang: "hi" } });
  });
  it("accepts the confirmed-items flow", () => {
    const r = parseRequest(JSON.stringify({ lang: "en", items: [{ brand: "Glycomet SR", salts: [{ name: "metformin", strengthMg: 500 }], form: "tab", release: "mr", dosesPerDay: 2 }] }));
    expect(r.ok).toBe(true);
  });
  it.each([
    ["not json", "{"],
    ["key outside rx-images/", JSON.stringify({ key: "raw-data/brands.csv", lang: "hi" })],
    ["unknown language", JSON.stringify({ key: "rx-images/a.jpg", lang: "fr" })],
    ["bad PIN", JSON.stringify({ key: "rx-images/a.jpg", pin: "12345" })],
    ["key and items together", JSON.stringify({ key: "rx-images/a.jpg", items: [] })],
    ["empty body", ""],
  ])("rejects %s", (_name, body) => expect(parseRequest(body).ok).toBe(false));
});

describe("scan-start toResponse", () => {
  it("SUCCEEDED → 200 ScanResult with CORS", () => {
    const res = toResponse({ status: "SUCCEEDED", output: JSON.stringify({ ...result(), speakError: { x: 1 } }) });
    expect(res.statusCode).toBe(200);
    expect(res.headers?.["Access-Control-Allow-Origin"]).toBeDefined();
    const body = JSON.parse(res.body) as Record<string, unknown>;
    expect(body.scanId).toBe("01TEST");
    expect(body).not.toHaveProperty("speakError"); // internal fields stripped
  });
  it("UNREADABLE_IMAGE → 422 error shape", () => {
    const res = toResponse({ status: "FAILED", error: "UNREADABLE_IMAGE" });
    expect(res.statusCode).toBe(422);
    expect((JSON.parse(res.body) as { error: { code: string } }).error.code).toBe("UNREADABLE_IMAGE");
  });
  it("other failures / bad output → 500 INTERNAL", () => {
    expect(toResponse({ status: "FAILED", error: "States.Timeout" }).statusCode).toBe(500);
    expect(toResponse({ status: "SUCCEEDED", output: JSON.stringify({ nope: 1 }) }).statusCode).toBe(500);
  });
});
