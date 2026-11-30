import { z } from "zod";

/** Clean CSV rows (see docs/DATA_MODEL.md → CSV formats). Values arrive as strings. */
const nonEmpty = z.string().trim().min(1);
const rupees = z
  .string()
  .trim()
  .regex(/^\d+(\.\d{1,2})?$/, "mrp_rupees must be like 47.00");

export const PmbjpRowSchema = z.object({
  drug_code: nonEmpty,
  generic_name: nonEmpty,
  unit_size: nonEmpty,
  mrp_rupees: rupees,
  group: z.string().trim().default(""),
  salts: nonEmpty,
  form: nonEmpty,
  release: z.string().trim().default(""),
});
export type PmbjpRow = z.infer<typeof PmbjpRowSchema>;

export const BrandRowSchema = z.object({
  brand: nonEmpty,
  maker: z.string().trim().default(""),
  salts: nonEmpty,
  form: nonEmpty,
  release: z.string().trim().default(""),
  pack_size: z.string().trim().regex(/^[1-9]\d*$/, "pack_size must be a positive integer"),
  mrp_rupees: rupees,
  source: nonEmpty,
  verified_on: z
    .string()
    .trim()
    .regex(/^(\d{4}-\d{2}-\d{2})?$/, "verified_on must be YYYY-MM-DD or empty")
    .default(""),
});
export type BrandRow = z.infer<typeof BrandRowSchema>;

export const KendraRowSchema = z.object({
  kendra_id: nonEmpty,
  name: nonEmpty,
  address: nonEmpty,
  district: z.string().trim().default(""),
  state: z.string().trim().default(""),
  pin: z.string().trim().regex(/^[1-9]\d{5}$/, "pin must be 6 digits"),
  phone: z.string().trim().default(""),
});
export type KendraRow = z.infer<typeof KendraRowSchema>;

export const ETL_FILES = ["pmbjp_products.csv", "kendras.csv", "brands.csv"] as const;
export type EtlFile = (typeof ETL_FILES)[number];

export const EtlEventSchema = z.object({
  files: z.array(z.enum(ETL_FILES)).min(1).optional(),
});
export type EtlEvent = z.infer<typeof EtlEventSchema>;
