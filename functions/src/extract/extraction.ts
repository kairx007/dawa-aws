import { ModelOutputSchema, type ExtractedItem } from "@ds/shared";
import { ModelOutputError, UnreadableImageError } from "./errors.js";
import { postprocess } from "./postprocess.js";
import { USER_PROMPT, retryPrompt } from "./prompt.js";
import type { PrescriptionImage, VisionExtractor } from "./providers/types.js";

export interface ExtractionResult {
  items: ExtractedItem[];
  retried: boolean;
}

/** Call the provider, validate with zod (retry once with the issues), then post-process. */
export async function runExtraction(provider: VisionExtractor, image: PrescriptionImage): Promise<ExtractionResult> {
  let parsed = ModelOutputSchema.safeParse(await provider.extract(image, USER_PROMPT));
  let retried = false;
  if (!parsed.success) {
    retried = true;
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    parsed = ModelOutputSchema.safeParse(await provider.extract(image, retryPrompt(issues)));
    if (!parsed.success) throw new ModelOutputError("Model output failed validation twice");
  }
  const items = postprocess(parsed.data.items);
  if (items.length === 0) throw new UnreadableImageError("No medicines found");
  return { items, retried };
}
