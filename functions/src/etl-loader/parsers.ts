import {
  BrandRowSchema,
  KendraRowSchema,
  PmbjpRowSchema,
  buildSaltKey,
  normaliseBrand,
  parseSaltList,
  rupeesToPaise,
  unitPaise,
  type EtlFile,
} from "@ds/shared";
import type { ZodType } from "zod";

export type Item = Record<string, string | number> & { PK: string; SK: string };

export type ParseResult = { ok: true; item: Item } | { ok: false; issues: string[] };

/**
 * Units per pack from the PMBJP unit size. "10's", "100's Bottle", "30's in mono-carton",
 * "10 s in container", "15 tablets" → count; anything else ("100 ml", "1 vial", "200 MD")
 * counts as one pack unit (priced per bottle / vial / inhaler).
 */
export function packSizeFromUnitSize(unitSize: string): number {
  const count = /^\s*(\d+)\s*(?:['’]\s*s|\s?s|nos?|tabs?|tablets?|caps?|capsules?)\b/i.exec(unitSize) ?? /^\s*(\d+)\s*$/.exec(unitSize);
  const n = count?.[1] ? Number(count[1]) : 1;
  return n >= 1 ? n : 1;
}

function validate<T>(schema: ZodType<T>, row: unknown): { ok: true; data: T } | { ok: false; issues: string[] } {
  const r = schema.safeParse(row);
  return r.success
    ? { ok: true, data: r.data }
    : { ok: false, issues: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) };
}

const saltKeyFrom = (salts: string, form: string, release: string): string =>
  buildSaltKey({ salts: parseSaltList(salts), form, release });

const guard = (fn: () => Item): ParseResult => {
  try {
    return { ok: true, item: fn() };
  } catch (err) {
    return { ok: false, issues: [err instanceof Error ? err.message : "invalid row"] };
  }
};

export function genericItem(row: unknown): ParseResult {
  const v = validate(PmbjpRowSchema, row);
  if (!v.ok) return v;
  const r = v.data;
  return guard(() => {
    const saltKey = saltKeyFrom(r.salts, r.form, r.release);
    const packSize = packSizeFromUnitSize(r.unit_size);
    const mrpPaise = rupeesToPaise(r.mrp_rupees);
    return {
      PK: `SALT#${saltKey}`,
      SK: `GENERIC#${r.drug_code}`,
      name: r.generic_name,
      unitSize: r.unit_size,
      packSize,
      mrpPaise,
      unitPaise: unitPaise(mrpPaise, packSize),
      group: r.group,
    };
  });
}

export function brandItem(row: unknown): ParseResult {
  const v = validate(BrandRowSchema, row);
  if (!v.ok) return v;
  const r = v.data;
  return guard(() => {
    const saltKey = saltKeyFrom(r.salts, r.form, r.release);
    const brandNorm = normaliseBrand(r.brand);
    if (!brandNorm) throw new RangeError("brand is empty after normalising");
    const packSize = Number(r.pack_size);
    const mrpPaise = rupeesToPaise(r.mrp_rupees);
    return {
      PK: `BRAND#${brandNorm}`,
      SK: `STR#${saltKey}`,
      GSI1PK: `SALT#${saltKey}`,
      GSI1SK: `BRAND#${brandNorm}`,
      // Sparse type index: lets match-price load all brands with one Query (no Scan).
      GSI2PK: "TYPE#BRAND",
      GSI2SK: `BRAND#${brandNorm}#${saltKey}`,
      brand: r.brand,
      maker: r.maker,
      packSize,
      mrpPaise,
      unitPaise: unitPaise(mrpPaise, packSize),
      source: r.source,
      verifiedOn: r.verified_on,
    };
  });
}

export function kendraItem(row: unknown): ParseResult {
  const v = validate(KendraRowSchema, row);
  if (!v.ok) return v;
  const r = v.data;
  return {
    ok: true,
    item: {
      PK: `PIN#${r.pin}`,
      SK: `KENDRA#${r.kendra_id}`,
      GSI2PK: `PIN3#${r.pin.slice(0, 3)}`,
      GSI2SK: `PIN#${r.pin}#${r.kendra_id}`,
      name: r.name,
      address: r.address,
      district: r.district,
      state: r.state,
      phone: r.phone,
    },
  };
}

export const PARSERS: Readonly<Record<EtlFile, { count: "generics" | "brands" | "kendras"; parse: (row: unknown) => ParseResult }>> = {
  "pmbjp_products.csv": { count: "generics", parse: genericItem },
  "brands.csv": { count: "brands", parse: brandItem },
  "kendras.csv": { count: "kendras", parse: kendraItem },
};
