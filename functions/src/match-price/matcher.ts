import { DAYS_PER_MONTH, buildSaltKey, type MatchItem, type ScanItem, type Totals } from "@ds/shared";
import type { BrandEntry, BrandIndex } from "./brandIndex.js";

export const CONFIDENCE_THRESHOLD = 0.75;

export interface Generic {
  drugCode: string;
  name: string;
  unitPaise: number;
  packSize: number;
}

export interface Resolution {
  saltKey: string | null;
  brand: BrandEntry | null;
  needsConfirmation: boolean;
}

/** mg values in a saltKey: "glimepiride:1+metformin:500#tab#mr" → [1, 500]. */
export const saltKeyStrengths = (saltKey: string): number[] =>
  (saltKey.split("#")[0] ?? "").split("+").map((s) => Number(s.slice(s.lastIndexOf(":") + 1)));

/** Numbers written in a brand name: "Telma-AM 40/5" → [40, 5]. */
const writtenNumbers = (text: string): number[] => [...text.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;

/**
 * A catalog entry is consistent with the prescription when every strength the model read and
 * every number written in the name exists in the entry (written numbers may be mg or mcg).
 */
export function isConsistent(entry: BrandEntry, item: MatchItem): boolean {
  const mgs = saltKeyStrengths(entry.saltKey);
  const modelMgs = item.salts.flatMap((s) => (s.strengthMg === null ? [] : [s.strengthMg]));
  if (!modelMgs.every((m) => mgs.some((x) => near(x, m)))) return false;
  const written = writtenNumbers(item.brandAsWritten ?? item.brand ?? "");
  return written.every((w) => mgs.some((x) => near(x, w) || near(x * 1000, w)));
}

/** saltKey from the model's salts, or null when any strength is unknown. */
export function modelSaltKey(item: MatchItem): string | null {
  if (item.salts.length === 0 || item.salts.some((s) => s.strengthMg === null)) return null;
  try {
    return buildSaltKey({
      salts: item.salts.map((s) => ({ name: s.name, strength: s.strengthMg ?? 0, unit: "mg" as const })),
      form: item.form,
      release: item.release,
    });
  } catch {
    return null;
  }
}

/** Trust the catalog over the model; anything fuzzy or model-built needs confirmation. */
export function resolveItem(item: MatchItem, index: BrandIndex): Resolution {
  const names = [item.brand, item.brandAsWritten].filter((n): n is string => !!n);
  for (const name of names) {
    const found = index.lookup(name);
    if (found.kind === "none") continue;
    const consistent = found.candidates.filter((c) => isConsistent(c, item));
    const keys = new Set(consistent.map((c) => c.saltKey));
    const only = consistent[0];
    if (keys.size === 1 && only) return { saltKey: only.saltKey, brand: only, needsConfirmation: found.kind === "fuzzy" };
  }
  return { saltKey: modelSaltKey(item), brand: null, needsConfirmation: true };
}

/** Lowest unit price among generics with exactly this saltKey (caller queries by exact PK). */
export function pickCheapestGeneric(generics: Generic[]): Generic | null {
  return generics.reduce<Generic | null>((best, g) => (!best || g.unitPaise < best.unitPaise ? g : best), null);
}

export function buildScanItem(item: MatchItem, resolution: Resolution, generic: Generic | null): ScanItem {
  const dosesUnknown = item.dosesPerDay === null;
  const perDay = item.dosesPerDay ?? 1;
  const needsConfirmation =
    resolution.needsConfirmation || item.confidence < CONFIDENCE_THRESHOLD || dosesUnknown;

  const base = {
    input: item,
    saltKey: resolution.saltKey,
    brandPrice: resolution.brand ? { unitPaise: resolution.brand.unitPaise, source: resolution.brand.source } : null,
    generic,
    needsConfirmation,
  };
  if (!resolution.saltKey || !generic) return { ...base, status: "NO_GENERIC", monthlySavingPaise: 0 };
  if (!resolution.brand) return { ...base, status: "BRAND_PRICE_UNKNOWN", monthlySavingPaise: 0 };
  const saving = Math.max(0, (resolution.brand.unitPaise - generic.unitPaise) * perDay * DAYS_PER_MONTH);
  return { ...base, status: "MATCHED", monthlySavingPaise: Math.round(saving) };
}

/** Sums over MATCHED items taken at least once a day (SOS / 0 doses excluded). */
export function computeTotals(items: ScanItem[]): Totals {
  let brand = 0;
  let generic = 0;
  let saving = 0;
  for (const i of items) {
    const perDay = i.input.dosesPerDay ?? 1;
    if (i.status !== "MATCHED" || perDay <= 0 || !i.brandPrice || !i.generic) continue;
    brand += Math.round(i.brandPrice.unitPaise * perDay * DAYS_PER_MONTH);
    generic += Math.round(i.generic.unitPaise * perDay * DAYS_PER_MONTH);
    saving += i.monthlySavingPaise;
  }
  return { monthlyBrandPaise: brand, monthlyGenericPaise: generic, monthlySavingPaise: saving, yearlySavingPaise: saving * 12 };
}
