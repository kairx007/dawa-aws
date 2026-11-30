import type { Kendra, KendrasResponse } from "@ds/shared";

/** Google Maps search link — no API key needed. */
export function mapsUrl(address: string, pin: string): string {
  const q = new URLSearchParams({ api: "1", query: `Jan Aushadhi Kendra ${address} ${pin}` });
  return `https://www.google.com/maps/search/?${q.toString()}`;
}

/**
 * Exact-PIN Kendras first; if fewer than `limit`, fill with same-PIN3 Kendras sorted by
 * |pin − target| (ties by id for stable output). Deduped by id.
 */
export function rankKendras(exact: Kendra[], nearby: Kendra[], pin: string, limit: number): KendrasResponse {
  const target = Number(pin);
  const seen = new Set<string>();
  const out: Kendra[] = [];
  const take = (k: Kendra): void => {
    if (out.length >= limit || seen.has(k.id)) return;
    seen.add(k.id);
    out.push(k);
  };
  [...exact].sort((a, b) => a.id.localeCompare(b.id)).forEach(take);
  [...nearby]
    .sort((a, b) => Math.abs(Number(a.pin) - target) - Math.abs(Number(b.pin) - target) || a.id.localeCompare(b.id))
    .forEach(take);
  const matchType = exact.length > 0 ? "EXACT_PIN" : out.length > 0 ? "NEARBY_PIN" : "NONE";
  return { pin, matchType, kendras: out };
}
