/**
 * PMBJP product list (official CSV export) → data/clean/pmbjp_products.csv (+ pmbjp_unparsed.csv).
 * Usage: bun data/scripts/clean_pmbjp.ts [data/raw/pmbjp_products_2026-11-30.csv]
 */
import { join } from "node:path";
import { readCsv, tidy, writeCsv } from "./lib/csv.ts";
import { parseGenericName } from "./lib/parse-pmbjp.ts";

const root = join(import.meta.dir, "../..");
const input = process.argv[2] ?? join(root, "data/raw/pmbjp_products_2026-11-30.csv");
const rows = readCsv(input);

const clean: Array<Record<string, string>> = [];
const unparsed: Array<Record<string, string>> = [];

for (const r of rows) {
  const code = tidy(r["Drug Code"]);
  const name = tidy(r["Generic Name"]);
  const mrp = tidy(r["MRP"]);
  const reject = (reason: string): void => void unparsed.push({ drug_code: code, generic_name: name, reason });

  if (!code || !name) reject("missing code or name");
  else if (!/^\d+(\.\d{1,2})?$/.test(mrp) || Number(mrp) <= 0) reject("mrp missing or 0");
  else {
    const p = parseGenericName(name);
    if (!p.ok) reject(p.reason);
    else
      clean.push({
        drug_code: code,
        generic_name: name,
        unit_size: tidy(r["Unit Size"]),
        mrp_rupees: Number(mrp).toFixed(2),
        group: tidy(r["Group Name"]),
        ...p.value,
      });
  }
}

writeCsv(join(root, "data/clean/pmbjp_products.csv"), ["drug_code", "generic_name", "unit_size", "mrp_rupees", "group", "salts", "form", "release"], clean);
writeCsv(join(root, "data/clean/pmbjp_unparsed.csv"), ["drug_code", "generic_name", "reason"], unparsed);

const reasons = unparsed.reduce<Record<string, number>>((acc, u) => {
  const k = u.reason?.replace(/\(.*\)/, "(…)") ?? "";
  acc[k] = (acc[k] ?? 0) + 1;
  return acc;
}, {});
console.log(`rows ${rows.length} → clean ${clean.length}, unparsed ${unparsed.length}`, reasons);
