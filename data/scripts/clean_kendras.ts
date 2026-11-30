/**
 * Jan Aushadhi Kendra list (official CSV export) → data/clean/kendras.csv.
 * - The source `Name` column is the store owner's personal name; it is NOT copied (privacy).
 * - The source has no phone column, so `phone` is empty.
 * - States are normalised to the 36 official names. When the state column holds a district
 *   (e.g. "Ahmedabad"), it becomes the district and the state is taken from other Kendras in
 *   this same file with the same 3-digit PIN prefix (majority vote).
 * Usage: bun data/scripts/clean_kendras.ts [data/raw/kendras_2026-11-30.csv]
 */
import { join } from "node:path";
import { readCsv, tidy, writeCsv } from "./lib/csv.ts";
import { matchState } from "./lib/states.ts";

const root = join(import.meta.dir, "../..");
const input = process.argv[2] ?? join(root, "data/raw/kendras_2026-11-30.csv");
const rows = readCsv(input);
const PIN = /\b[1-9]\d{5}\b/;

interface Draft {
  kendra_id: string;
  address: string;
  district: string;
  state: string | null;
  pin: string;
}

const drafts: Draft[] = [];
let invalid = 0;
for (const r of rows) {
  const id = tidy(r["Kendra Code"]);
  const address = tidy(r["Address"]);
  const pin = PIN.exec(tidy(r["Pin Code"]))?.[0] ?? PIN.exec(address)?.[0];
  if (!/^PMBJK\d+$/.test(id) || !pin || !address) {
    invalid++;
    continue;
  }
  const rawState = tidy(r["State Name"]);
  const m = matchState(rawState);
  let district = tidy(r["District Name"]);
  if (m?.rest && !district) district = m.rest;
  if (!m && !district && !/[()]/.test(rawState)) district = rawState;
  drafts.push({ kendra_id: id, address, district, state: m?.state ?? null, pin });
}

// PIN3 → majority state, learned from rows whose state was recognised.
const votes = new Map<string, Map<string, number>>();
for (const d of drafts) {
  if (!d.state) continue;
  const v = votes.get(d.pin.slice(0, 3)) ?? new Map<string, number>();
  v.set(d.state, (v.get(d.state) ?? 0) + 1);
  votes.set(d.pin.slice(0, 3), v);
}
const majority = (pin3: string): string | null =>
  [...(votes.get(pin3) ?? new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

let inferred = 0;
let unresolved = 0;
const out = drafts.map((d) => {
  let state = d.state;
  if (!state) {
    state = majority(d.pin.slice(0, 3));
    if (state) inferred++;
    else unresolved++;
  }
  return {
    kendra_id: d.kendra_id,
    name: `Jan Aushadhi Kendra ${d.kendra_id}`,
    address: d.address,
    district: d.district,
    state: state ?? "",
    pin: d.pin,
    phone: "",
  };
});

writeCsv(join(root, "data/clean/kendras.csv"), ["kendra_id", "name", "address", "district", "state", "pin", "phone"], out);
console.log(
  `rows ${rows.length} → clean ${out.length}, invalid ${invalid}, states ${new Set(out.map((o) => o.state)).size}, state inferred from PIN3 ${inferred}, unresolved ${unresolved}`,
);
