import { DISCLAIMER, ScanResultSchema, type KendrasResponse, type ScanResult, type UploadResponse } from "@ds/shared";
import type { ScanRequest } from "./api";
import { ApiError } from "./errors";

/**
 * Fixtures based on the docs/API_CONTRACT.md examples. Prices are illustrative demo values,
 * not catalog data. Mock-only triggers (file name or hint): "blank" → unreadable, "busy" → throttled.
 */
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

const base = {
  brandAsWritten: "Glycomet SR 500",
  brand: "Glycomet SR",
  salts: [{ name: "metformin", strengthMg: 500 }],
  form: "tab" as const,
  release: "mr" as const,
  dosesPerDay: 2,
  durationDays: 30,
  confidence: 0.91,
};

export const MOCK_SCAN: ScanResult = ScanResultSchema.parse({
  scanId: "01MOCKSCAN0000000000000000",
  lang: "hi",
  pin: "400076",
  items: [
    {
      input: base,
      status: "MATCHED",
      saltKey: "metformin:500#tab#mr",
      brandPrice: { unitPaise: 470, source: "pack label" },
      generic: { drugCode: "372", name: "Metformin Hydrochloride Prolonged release Tablets IP 500 mg", unitPaise: 108, packSize: 10 },
      monthlySavingPaise: 21720,
      needsConfirmation: false,
    },
    {
      input: { ...base, brandAsWritten: "Telma-AM 40/5", brand: "Telma-AM", salts: [{ name: "telmisartan", strengthMg: 40 }, { name: "amlodipine", strengthMg: 5 }], release: "ir", dosesPerDay: 1, confidence: 0.88 },
      status: "MATCHED",
      saltKey: "amlodipine:5+telmisartan:40#tab#ir",
      brandPrice: { unitPaise: 1650, source: "pharmacy bill" },
      generic: { drugCode: "417", name: "Telmisartan 40mg and Amlodipine 5mg Tablets IP", unitPaise: 166, packSize: 15 },
      monthlySavingPaise: 44520,
      needsConfirmation: false,
    },
    {
      input: { ...base, brandAsWritten: "Thyronorm 25", brand: "Thyronorm", salts: [{ name: "levothyroxine", strengthMg: 0.025 }], release: "ir", dosesPerDay: 1, confidence: 0.62 },
      status: "MATCHED",
      saltKey: "levothyroxine:0.025#tab#ir",
      brandPrice: { unitPaise: 180, source: "pack label" },
      generic: { drugCode: "1851", name: "Thyroxine Sodium Tablets IP 25mcg", unitPaise: 42, packSize: 100 },
      monthlySavingPaise: 4140,
      needsConfirmation: true,
    },
    {
      input: { ...base, brandAsWritten: "Zyrova F", brand: null, salts: [], form: "tab", release: "ir", dosesPerDay: null, confidence: 0.4 },
      status: "NO_GENERIC",
      saltKey: null,
      brandPrice: null,
      generic: null,
      monthlySavingPaise: 0,
      needsConfirmation: true,
    },
  ],
  totals: { monthlyBrandPaise: 83100, monthlyGenericPaise: 12720, monthlySavingPaise: 70380, yearlySavingPaise: 844560 },
  disclaimer: DISCLAIMER,
});

export const MOCK_KENDRAS: KendrasResponse = {
  pin: "400076",
  matchType: "EXACT_PIN",
  kendras: [
    { id: "PMBJK20625", name: "Jan Aushadhi Kendra PMBJK20625", address: "Shop No-1, Mukteshwar Ashram Corner, Adi Shankaracharya Marg, IIT Market", pin: "400076", district: "Mumbai Suburban", state: "Maharashtra", phone: "", mapsUrl: "https://www.google.com/maps/search/?api=1&query=Jan+Aushadhi+Kendra+IIT+Market+400076" },
    { id: "PMBJK08913", name: "Jan Aushadhi Kendra PMBJK08913", address: "Shop 3, Ghatkopar West", pin: "400075", district: "Mumbai", state: "Maharashtra", phone: "", mapsUrl: "https://www.google.com/maps/search/?api=1&query=Jan+Aushadhi+Kendra+Ghatkopar+400075" },
    { id: "PMBJK17117", name: "Jan Aushadhi Kendra PMBJK17117", address: "Near Station Road, Vikhroli", pin: "400079", district: "Mumbai", state: "Maharashtra", phone: "", mapsUrl: "https://www.google.com/maps/search/?api=1&query=Jan+Aushadhi+Kendra+Vikhroli+400079" },
  ],
};

export const mockApi = {
  async createUpload(contentType: string): Promise<UploadResponse> {
    await delay(300);
    return { uploadUrl: "https://example.com/mock-upload", key: `rx-images/00000000-0000-4000-8000-000000000000.${contentType === "image/png" ? "png" : "jpg"}`, expiresIn: 300 };
  },
  async putImage(): Promise<void> {
    await delay(500);
  },
  async createScan(req: ScanRequest, hint: string): Promise<ScanResult> {
    await delay(2000);
    if (hint.includes("blank")) throw new ApiError("UNREADABLE_IMAGE");
    if (hint.includes("busy")) throw new ApiError("THROTTLED");
    if ("items" in req) {
      // Recalculate: everything the user confirmed is now trusted.
      return { ...MOCK_SCAN, lang: req.lang, items: MOCK_SCAN.items.map((i) => ({ ...i, needsConfirmation: false })) };
    }
    return { ...MOCK_SCAN, lang: req.lang };
  },
  async getKendras(pin: string): Promise<KendrasResponse> {
    await delay(400);
    return { ...MOCK_KENDRAS, pin };
  },
};
