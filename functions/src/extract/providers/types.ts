import type { ImageFormat } from "../postprocess.js";

export interface PrescriptionImage {
  bytes: Uint8Array;
  format: ImageFormat;
}

/** A vision model that returns the raw `record_prescription` tool input (validated by the caller). */
export interface VisionExtractor {
  readonly name: "bedrock" | "groq";
  extract(image: PrescriptionImage, userPrompt: string): Promise<unknown>;
}
