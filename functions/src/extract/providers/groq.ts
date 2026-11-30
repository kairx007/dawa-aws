import { z } from "zod";
import { SYSTEM_PROMPT, TOOL_DESCRIPTION, TOOL_NAME, TOOL_SCHEMA } from "../prompt.js";
import { ThrottledError, UnreadableImageError } from "../errors.js";
import type { PrescriptionImage, VisionExtractor } from "./types.js";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const TIMEOUT_MS = 20_000;

/** Only the fields we read from Groq's (OpenAI-compatible) response. */
const GroqResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          tool_calls: z
            .array(z.object({ function: z.object({ name: z.string(), arguments: z.string() }) }))
            .optional()
            .nullable(),
        }),
      }),
    )
    .min(1),
});

export interface GroqConfig {
  modelId: string;
  /** Returns the API key (read from SSM SecureString in Lambda; never from plain env). */
  getApiKey: () => Promise<string>;
}

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Groq vision model with a forced function call. No Bedrock Guardrail: safety comes from the strict schema + post-processing. */
export class GroqExtractor implements VisionExtractor {
  readonly name = "groq" as const;

  constructor(
    private readonly config: GroqConfig,
    private readonly fetchFn: Fetch = (url, init) => fetch(url, init),
  ) {}

  async extract(image: PrescriptionImage, userPrompt: string): Promise<unknown> {
    const apiKey = await this.config.getApiKey();
    const dataUrl = `data:image/${image.format};base64,${Buffer.from(image.bytes).toString("base64")}`;
    const res = await this.fetchFn(GROQ_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        model: this.config.modelId,
        temperature: 0,
        max_tokens: 1500,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: userPrompt },
              { type: "image_url", image_url: { url: dataUrl } },
            ],
          },
        ],
        tools: [{ type: "function", function: { name: TOOL_NAME, description: TOOL_DESCRIPTION, parameters: TOOL_SCHEMA } }],
        tool_choice: { type: "function", function: { name: TOOL_NAME } },
      }),
    });

    if (res.status === 429) throw new ThrottledError("Groq rate limit reached");
    if (!res.ok) throw new Error(`Groq request failed with HTTP ${res.status}`);

    const body = GroqResponseSchema.parse(await res.json());
    const call = body.choices[0]?.message.tool_calls?.find((c) => c.function.name === TOOL_NAME);
    if (!call) throw new UnreadableImageError("Model returned no tool output");
    try {
      return JSON.parse(call.function.arguments) as unknown;
    } catch {
      return { invalidJson: true };
    }
  }
}
