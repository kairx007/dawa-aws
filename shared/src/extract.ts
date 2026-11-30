import { z } from "zod";
import { FORMS, RELEASES } from "./saltKey.js";

/** Input to the extract Lambda (from Step Functions). */
export const ExtractInputSchema = z.object({
  key: z.string().regex(/^rx-images\/[A-Za-z0-9._-]{1,200}\.(jpe?g|png|webp)$/i, "key must be rx-images/<id>.<jpg|png|webp>"),
  lang: z.string().regex(/^[a-z]{2}$/, "lang must be a 2-letter code"),
  pin: z
    .string()
    .regex(/^[1-9]\d{5}$/)
    .optional(),
});
export type ExtractInput = z.infer<typeof ExtractInputSchema>;

/**
 * Short, pattern-restricted text: medicine names and dose codes only. This is a
 * structural guardrail — free text (advice, names, phone numbers) cannot pass.
 */
const shortText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[\p{L}\p{N} .,'()/+%&-]+$/u, "unexpected characters");

export const SaltSchema = z.object({
  name: shortText(60),
  strengthMg: z.number().positive().max(100000).nullable(),
});

/** What the model must return via the `record_prescription` tool. */
export const ModelItemSchema = z.object({
  brandAsWritten: shortText(80),
  brand: shortText(80).nullable(),
  salts: z.array(SaltSchema).max(6),
  form: z.enum(FORMS),
  release: z.enum(RELEASES),
  doseText: shortText(40).nullable(),
  dosesPerDay: z.number().min(0).max(12).nullable(),
  durationDays: z.number().int().min(0).max(3650).nullable(),
  confidence: z.number().min(0).max(1),
});
export type ModelItem = z.infer<typeof ModelItemSchema>;

export const ModelOutputSchema = z.object({
  items: z.array(ModelItemSchema).max(20),
});
export type ModelOutput = z.infer<typeof ModelOutputSchema>;

/** Validated item returned by the extract Lambda (docs/phases/PHASE_03_EXTRACT.md). */
export const ExtractedItemSchema = ModelItemSchema.omit({ doseText: true });
export type ExtractedItem = z.infer<typeof ExtractedItemSchema>;

export const ExtractOutputSchema = ExtractInputSchema.extend({
  items: z.array(ExtractedItemSchema).min(1),
});
export type ExtractOutput = z.infer<typeof ExtractOutputSchema>;

/** JSON schema for the model tool (no `$schema` key; some providers reject it). */
export function modelOutputJsonSchema(): Record<string, unknown> {
  const { $schema: _ignored, ...schema } = z.toJSONSchema(ModelOutputSchema) as Record<string, unknown>;
  return schema;
}
