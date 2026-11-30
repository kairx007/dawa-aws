import { GetObjectCommand } from "@aws-sdk/client-s3";
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { ExtractInputSchema, type ExtractOutput } from "@ds/shared";
import { logger } from "../lib/powertools.js";
import { s3 } from "../lib/s3.js";
import { UnreadableImageError } from "./errors.js";
import { runExtraction } from "./extraction.js";
import { detectImageFormat } from "./postprocess.js";
import { BedrockExtractor } from "./providers/bedrock.js";
import { GroqExtractor } from "./providers/groq.js";
import type { VisionExtractor } from "./providers/types.js";

/** Bedrock rejects images > 3.75 MB; the frontend compresses to ≤ 1 MB. */
const MAX_IMAGE_BYTES = 3_750_000;

const requireEnv = (name: string): string => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} must be set`);
  return v;
};

let cachedKey: Promise<string> | undefined;
const ssm = new SSMClient({});
const groqApiKey = (): Promise<string> =>
  (cachedKey ??= ssm
    .send(new GetParameterCommand({ Name: requireEnv("GROQ_API_KEY_PARAM"), WithDecryption: true }))
    .then((r) => {
      const v = r.Parameter?.Value;
      if (!v) throw new Error("Groq API key parameter is empty");
      return v;
    })
    .catch((err: unknown) => {
      cachedKey = undefined;
      throw err;
    }));

/** Chosen once per container by EXTRACT_PROVIDER (set from CDK context `extractProvider`). */
function createProvider(): VisionExtractor {
  const provider = process.env.EXTRACT_PROVIDER ?? "bedrock";
  if (provider === "groq") return new GroqExtractor({ modelId: requireEnv("GROQ_MODEL_ID"), getApiKey: groqApiKey });
  if (provider === "bedrock")
    return new BedrockExtractor({
      modelId: requireEnv("BEDROCK_MODEL_ID"),
      guardrailId: requireEnv("GUARDRAIL_ID"),
      guardrailVersion: requireEnv("GUARDRAIL_VERSION"),
    });
  throw new Error(`Unknown EXTRACT_PROVIDER: ${provider}`);
}

const provider = createProvider();

export const handler = async (event: unknown): Promise<ExtractOutput> => {
  const input = ExtractInputSchema.parse(event);
  const started = Date.now();

  const obj = await s3.send(new GetObjectCommand({ Bucket: requireEnv("BUCKET_NAME"), Key: input.key }));
  const bytes = obj.Body ? await obj.Body.transformToByteArray() : new Uint8Array();
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) throw new UnreadableImageError("Image is empty or too large");
  const format = detectImageFormat(bytes);
  if (!format) throw new UnreadableImageError("Unsupported image format");

  const { items, retried } = await runExtraction(provider, { bytes, format });
  // Counts and timings only — never medicine names or model output.
  logger.info("extract complete", {
    provider: provider.name,
    items: items.length,
    lowConfidence: items.filter((i) => i.confidence < 0.75).length,
    retried,
    imageBytes: bytes.length,
    ms: Date.now() - started,
  });
  return { ...input, items };
};
