import { z } from "zod";
import type { Node } from "constructs";

const originsSchema = z.array(z.url()).min(1);
const emailSchema = z.email().optional();

const extractSchema = z.object({
  provider: z.enum(["bedrock", "groq"]).default("bedrock"),
  /** Inference profile ID (au./apac./global.), not a base model ID. */
  bedrockModelId: z
    .string()
    .regex(/^(au|apac|global)\.[a-z0-9.:-]+$/, "use an au./apac./global. inference profile ID")
    .default("au.anthropic.claude-sonnet-5-5"),
  groqModelId: z.string().min(1).default("qwen/qwen3.8-27b"),
  /** SSM SecureString holding the Groq API key (created by a human, never in the repo). */
  groqApiKeyParam: z
    .string()
    .regex(/^\/[A-Za-z0-9_.\-/]+$/)
    .default("/dawa-saathi/groq-api-key"),
});
export type ExtractConfig = z.infer<typeof extractSchema>;

const domainSchema = z
  .string()
  .regex(/^[a-z0-9-]+(\.[a-z0-9-]+){2,}$/, "customDomain must be a subdomain like app.example.com")
  .optional();

export interface StackConfig {
  allowedOrigins: string[];
  alertEmail?: string;
  customDomain?: string;
  extract: ExtractConfig;
}

const optional = (v: unknown): unknown => (v === "" || v === null ? undefined : v);

/** Reads and validates CDK context. `allowedOrigins` may be a JSON string (CLI -c) or an array (cdk.json). */
export function readConfig(node: Node): StackConfig {
  const rawOrigins: unknown = node.tryGetContext("allowedOrigins") ?? ["http://localhost:3000"];
  const origins: unknown = typeof rawOrigins === "string" ? JSON.parse(rawOrigins) : rawOrigins;
  const ctx = (k: string): unknown => optional(node.tryGetContext(k));
  return {
    allowedOrigins: originsSchema.parse(origins),
    alertEmail: emailSchema.parse(ctx("alertEmail")),
    customDomain: domainSchema.parse(ctx("customDomain")),
    extract: extractSchema.parse({
      provider: ctx("extractProvider"),
      bedrockModelId: ctx("bedrockModelId"),
      groqModelId: ctx("groqModelId"),
      groqApiKeyParam: ctx("groqApiKeyParam"),
    }),
  };
}
