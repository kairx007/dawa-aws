import {
  BedrockRuntimeClient,
  ConverseCommand,
  type ConverseCommandOutput,
  type ToolInputSchema,
} from "@aws-sdk/client-bedrock-runtime";
import { SYSTEM_PROMPT, TOOL_DESCRIPTION, TOOL_NAME, TOOL_SCHEMA } from "../prompt.js";
import { ThrottledError, UnreadableImageError } from "../errors.js";
import type { PrescriptionImage, VisionExtractor } from "./types.js";

type Send = (cmd: ConverseCommand) => Promise<ConverseCommandOutput>;

export interface BedrockConfig {
  modelId: string;
  guardrailId: string;
  guardrailVersion: string;
}

/** Bedrock Converse with a forced tool and the guardrail on every call. */
export class BedrockExtractor implements VisionExtractor {
  readonly name = "bedrock" as const;

  constructor(
    private readonly config: BedrockConfig,
    private readonly send: Send = (cmd) => defaultClient().send(cmd),
  ) {}

  async extract(image: PrescriptionImage, userPrompt: string): Promise<unknown> {
    let res: ConverseCommandOutput;
    try {
      res = await this.send(
        new ConverseCommand({
          modelId: this.config.modelId,
          system: [{ text: SYSTEM_PROMPT }],
          messages: [
            {
              role: "user",
              content: [{ image: { format: image.format, source: { bytes: image.bytes } } }, { text: userPrompt }],
            },
          ],
          toolConfig: {
            tools: [
              {
                toolSpec: {
                  name: TOOL_NAME,
                  description: TOOL_DESCRIPTION,
                  inputSchema: { json: TOOL_SCHEMA as NonNullable<ToolInputSchema.JsonMember["json"]> },
                },
              },
            ],
            toolChoice: { tool: { name: TOOL_NAME } },
          },
          inferenceConfig: { temperature: 0, maxTokens: 1500 },
          guardrailConfig: {
            guardrailIdentifier: this.config.guardrailId,
            guardrailVersion: this.config.guardrailVersion,
          },
        }),
      );
    } catch (err) {
      if (err instanceof Error && err.name === "ThrottlingException") throw new ThrottledError("Bedrock throttled");
      throw err;
    }

    if (res.stopReason === "guardrail_intervened") throw new UnreadableImageError("Blocked by guardrail");
    const toolUse = res.output?.message?.content?.find((c) => c.toolUse?.name === TOOL_NAME)?.toolUse;
    if (!toolUse) throw new UnreadableImageError("Model returned no tool output");
    return toolUse.input;
  }
}

let client: BedrockRuntimeClient | undefined;
const defaultClient = (): BedrockRuntimeClient => (client ??= new BedrockRuntimeClient({}));
