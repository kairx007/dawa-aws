import { distance } from "fastest-levenshtein";

/** One catalog brand row (from a BRAND# item). */
export interface BrandEntry {
  brand: string;
  saltKey: string;
  unitPaise: number;
  source: string;
}

export const FUZZY_THRESHOLD = 0.85;

const STRENGTH_TOKEN = /^(\d+(\.\d+)?(\/\d+(\.\d+)?)*(mg|mcg|µg|g)?|mg|mcg|µg|g)$/i;

/** Lowercase, drop trailing strength tokens, remove spaces / hyphens / dots: "Glycomet-GP 1" → "glycometgp". */
export function brandNorm(raw: string): string {
  const tokens = raw.toLowerCase().trim().split(/\s+/);
  while (tokens.length > 1 && STRENGTH_TOKEN.test(tokens[tokens.length - 1] ?? "")) tokens.pop();
  return tokens.join("").replace(/[\s.\-]/g, "");
}

export const similarity = (a: string, b: string): number =>
  a.length === 0 && b.length === 0 ? 1 : 1 - distance(a, b) / Math.max(a.length, b.length);

export type BrandLookup =
  | { kind: "exact"; candidates: BrandEntry[] }
  | { kind: "fuzzy"; candidates: BrandEntry[]; score: number }
  | { kind: "none" };

/** In-memory brand index. A norm maps to several entries when strengths differ (Glycomet SR 500 / 1000). */
export class BrandIndex {
  private readonly byNorm = new Map<string, BrandEntry[]>();

  constructor(entries: BrandEntry[]) {
    for (const e of entries) {
      const n = brandNorm(e.brand);
      if (!n) continue;
      const list = this.byNorm.get(n) ?? [];
      list.push(e);
      this.byNorm.set(n, list);
    }
  }

  get size(): number {
    return this.byNorm.size;
  }

  lookup(name: string): BrandLookup {
    const n = brandNorm(name);
    if (!n) return { kind: "none" };
    const exact = this.byNorm.get(n);
    if (exact) return { kind: "exact", candidates: exact };
    let best: { norm: string; score: number } | null = null;
    for (const norm of this.byNorm.keys()) {
      const score = similarity(n, norm);
      if (score >= FUZZY_THRESHOLD && (!best || score > best.score)) best = { norm, score };
    }
    return best ? { kind: "fuzzy", candidates: this.byNorm.get(best.norm) ?? [], score: best.score } : { kind: "none" };
  }
}
