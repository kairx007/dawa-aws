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

/* ---------- HTTP API (docs/API_CONTRACT.md) ---------- */

export const UPLOAD_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const UploadRequestSchema = z.object({ contentType: z.enum(UPLOAD_CONTENT_TYPES) }).strict();
export type UploadRequest = z.infer<typeof UploadRequestSchema>;

export const UploadResponseSchema = z.object({
  uploadUrl: z.url(),
  key: z.string().regex(/^rx-images\/[0-9a-f-]{36}\.(jpg|png|webp)$/),
  expiresIn: z.number().int().positive(),
});
export type UploadResponse = z.infer<typeof UploadResponseSchema>;

export const KendrasQuerySchema = z.object({
  pin: z.string().regex(/^[1-9]\d{5}$/, "pin must be 6 digits"),
  limit: z.coerce.number().int().min(1).max(10).default(5),
});
export type KendrasQuery = z.infer<typeof KendrasQuerySchema>;

export const KendraSchema = z.object({
  id: z.string(),
  name: z.string(),
  address: z.string(),
  pin: z.string(),
  district: z.string(),
  state: z.string(),
  phone: z.string(),
  mapsUrl: z.url(),
});
export type Kendra = z.infer<typeof KendraSchema>;

export const MATCH_TYPES = ["EXACT_PIN", "NEARBY_PIN", "NONE"] as const;

export const KendrasResponseSchema = z.object({
  pin: z.string(),
  matchType: z.enum(MATCH_TYPES),
  kendras: z.array(KendraSchema),
});
export type KendrasResponse = z.infer<typeof KendrasResponseSchema>;
