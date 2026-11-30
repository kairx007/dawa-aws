import { z } from "zod";
import { ExtractInputSchema, ExtractedItemSchema } from "./extract.js";

export const DISCLAIMER = "Confirm with your pharmacist or doctor before switching medicines.";

export const LANGS = ["en", "hi", "mr", "ta", "te", "bn"] as const;

/**
 * An item to match: extracted by the model, or confirmed/edited by the user
 * (which may omit brandAsWritten, durationDays and confidence).
 */
export const MatchItemSchema = ExtractedItemSchema.extend({
  brandAsWritten: ExtractedItemSchema.shape.brandAsWritten.optional(),
  durationDays: ExtractedItemSchema.shape.durationDays.optional().default(null),
  confidence: ExtractedItemSchema.shape.confidence.optional().default(1),
});
export type MatchItem = z.infer<typeof MatchItemSchema>;

export const MatchInputSchema = z.object({
  key: z.string().optional(),
  lang: z.enum(LANGS).default("hi"),
  pin: z
    .string()
    .regex(/^[1-9]\d{5}$/)
    .optional(),
  items: z.array(MatchItemSchema).min(1).max(20),
});
export type MatchInput = z.infer<typeof MatchInputSchema>;

/** POST /scans body: photo flow `{ key, lang, pin? }` or confirmed-items flow `{ lang, pin?, items }`. */
export const ScanRequestSchema = z.union([
  MatchInputSchema.omit({ key: true }).strict(),
  ExtractInputSchema.extend({ lang: z.enum(LANGS).default("hi") }).strict(),
]);
export type ScanRequest = z.infer<typeof ScanRequestSchema>;

export const ITEM_STATUSES =["MATCHED", "NO_GENERIC", "BRAND_PRICE_UNKNOWN", "UNREADABLE"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const ScanItemSchema = z.object({
  input: MatchItemSchema,
  status: z.enum(ITEM_STATUSES),
  saltKey: z.string().nullable(),
  brandPrice: z.object({ unitPaise: z.number().int(), source: z.string() }).nullable(),
  generic: z
    .object({ drugCode: z.string(), name: z.string(), unitPaise: z.number().int(), packSize: z.number().int() })
    .nullable(),
  monthlySavingPaise: z.number().int().min(0),
  needsConfirmation: z.boolean(),
});
export type ScanItem = z.infer<typeof ScanItemSchema>;

export const TotalsSchema = z.object({
  monthlyBrandPaise: z.number().int().min(0),
  monthlyGenericPaise: z.number().int().min(0),
  monthlySavingPaise: z.number().int().min(0),
  yearlySavingPaise: z.number().int().min(0),
});
export type Totals = z.infer<typeof TotalsSchema>;

/** POST /scans response (docs/API_CONTRACT.md). summaryText/audioUrl are added by the speak step. */
export const ScanResultSchema = z.object({
  scanId: z.string(),
  lang: z.enum(LANGS),
  pin: z.string().optional(),
  items: z.array(ScanItemSchema),
  totals: TotalsSchema,
  summaryText: z.string().optional(),
  audioUrl: z.string().optional(),
  disclaimer: z.literal(DISCLAIMER),
});
export type ScanResult = z.infer<typeof ScanResultSchema>;
