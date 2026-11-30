import { describe, expect, it } from "bun:test";
import { ExtractInputSchema, ModelOutputSchema, modelOutputJsonSchema, type ModelItem } from "@ds/shared";
import { ModelOutputError, UnreadableImageError } from "../src/extract/errors.js";
import { runExtraction } from "../src/extract/extraction.js";
import { detectImageFormat, postprocess, postprocessItem } from "../src/extract/postprocess.js";
import { BedrockExtractor } from "../src/extract/providers/bedrock.js";
import { GroqExtractor } from "../src/extract/providers/groq.js";
import type { PrescriptionImage, VisionExtractor } from "../src/extract/providers/types.js";

const base: ModelItem = {
  brandAsWritten: "Glycomet SR 500",
  brand: "Glycomet SR",
  salts: [{ name: "Metformin Hydrochloride", strengthMg: 500 }],
  form: "tab",
  release: "dr", // the wrong value Groq returned in the trial
  doseText: "1-0-1",
  dosesPerDay: null,
  durationDays: 30,
  confidence: 0.95,
};
const image: PrescriptionImage = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0x00]), format: "jpeg" };

describe("postprocessItem", () => {
  it("release comes from the written SR marker, not the model", () => {
    expect(postprocessItem(base)?.release).toBe("mr");
    expect(postprocessItem({ ...base, brandAsWritten: "Pan 40 DR", release: "ir" })?.release).toBe("dr");
  });
  it("keeps the model release when nothing is written", () => {
    expect(postprocessItem({ ...base, brandAsWritten: "Pan 40", release: "dr" })?.release).toBe("dr");
  });
  it("normalises salts and parses doses", () => {
    const r = postprocessItem(base);
    expect(r?.salts).toEqual([{ name: "metformin", strengthMg: 500 }]);
    expect(r?.dosesPerDay).toBe(2);
  });
  it("takes form from written Tab/Cap/Syp", () => {
    expect(postprocessItem({ ...base, brandAsWritten: "Syp Crocin", form: "tab" })?.form).toBe("syr");
    expect(postprocessItem({ ...base, brandAsWritten: "Cap Omez 20", form: "tab" })?.form).toBe("cap");
  });
  it("lowers confidence for unknown strengths or salts", () => {
    expect(postprocessItem({ ...base, salts: [{ name: "x", strengthMg: null }] })?.confidence).toBe(0.75);
    expect(postprocessItem({ ...base, salts: [] })?.confidence).toBe(0.75);
    expect(postprocessItem({ ...base, confidence: 0.1, salts: [] })?.confidence).toBe(0);
  });
  it("drops items that look like phone numbers, but not dose digits", () => {
    expect(postprocessItem({ ...base, brandAsWritten: "98201 23456" })).toBeNull();
    expect(postprocessItem({ ...base, brandAsWritten: "Glycomet 1000 1-0-1" })).not.toBeNull();
  });
  it("output has no doseText field", () => {
    expect(postprocessItem(base)).not.toHaveProperty("doseText");
  });
});

describe("postprocess", () => {
  it("dedupes by written name", () => {
    expect(postprocess([base, { ...base, brandAsWritten: "glycomet  sr 500" }])).toHaveLength(1);
  });
});

describe("schemas as a structural guardrail", () => {
  it("rejects advice-like free text and overlong names", () => {
    const advice = { items: [{ ...base, brandAsWritten: "Stop taking this medicine!" }] };
    expect(ModelOutputSchema.safeParse(advice).success).toBe(false);
    const long = { items: [{ ...base, brandAsWritten: "a".repeat(81) }] };
    expect(ModelOutputSchema.safeParse(long).success).toBe(false);
  });
  it("only accepts rx-images/ keys", () => {
    expect(ExtractInputSchema.safeParse({ key: "rx-images/abc.jpg", lang: "hi" }).success).toBe(true);
    expect(ExtractInputSchema.safeParse({ key: "raw-data/brands.csv", lang: "hi" }).success).toBe(false);
    expect(ExtractInputSchema.safeParse({ key: "rx-images/../x.jpg", lang: "hi" }).success).toBe(false);
  });
  it("tool JSON schema has items and no $schema key", () => {
    const s = modelOutputJsonSchema();
    expect(s).not.toHaveProperty("$schema");
    expect(JSON.stringify(s)).toContain("brandAsWritten");
  });
});

describe("detectImageFormat", () => {
  it("reads magic bytes", () => {
    expect(detectImageFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(detectImageFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(detectImageFormat(new TextEncoder().encode("RIFF1234WEBPVP8 "))).toBe("webp");
    expect(detectImageFormat(new TextEncoder().encode("%PDF-1.7"))).toBeNull();
  });
});

const fakeProvider = (...outputs: unknown[]): VisionExtractor & { prompts: string[] } => {
  const prompts: string[] = [];
  return {
    name: "groq",
    prompts,
    extract: async (_img, prompt) => {
      prompts.push(prompt);
      return outputs.shift();
    },
  };
};

describe("runExtraction", () => {
  it("returns post-processed items", async () => {
    const r = await runExtraction(fakeProvider({ items: [base] }), image);
    expect(r.retried).toBe(false);
    expect(r.items[0]?.release).toBe("mr");
  });
  it("retries once with the validation issues", async () => {
    const p = fakeProvider({ items: [{ ...base, form: "pill" }] }, { items: [base] });
    const r = await runExtraction(p, image);
    expect(r.retried).toBe(true);
    expect(p.prompts[1]).toContain("failed validation");
  });
  it("fails after two invalid outputs", async () => {
    await expect(runExtraction(fakeProvider({ bad: 1 }, { bad: 2 }), image)).rejects.toBeInstanceOf(ModelOutputError);
  });
  it("no medicines → UnreadableImageError", async () => {
    const err = await runExtraction(fakeProvider({ items: [] }), image).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UnreadableImageError);
    expect((err as Error).name).toBe("UnreadableImageError");
  });
});

describe("BedrockExtractor", () => {
  const cfg = { modelId: "au.test-model", guardrailId: "gr-1", guardrailVersion: "1" };
  it("sends image, forced tool, temperature 0 and the guardrail", async () => {
    let sent: Record<string, unknown> = {};
    const p = new BedrockExtractor(cfg, async (cmd) => {
      sent = cmd.input as unknown as Record<string, unknown>;
      return {
        stopReason: "tool_use",
        output: { message: { role: "assistant", content: [{ toolUse: { toolUseId: "1", name: "record_prescription", input: { items: [] } } }] } },
        $metadata: {},
      } as never;
    });
    expect(await p.extract(image, "go")).toEqual({ items: [] });
    expect(sent).toMatchObject({
      modelId: "au.test-model",
      inferenceConfig: { temperature: 0, maxTokens: 1500 },
      guardrailConfig: { guardrailIdentifier: "gr-1", guardrailVersion: "1" },
      toolConfig: { toolChoice: { tool: { name: "record_prescription" } } },
    });
  });
  it("guardrail intervention → UnreadableImageError", async () => {
    const p = new BedrockExtractor(cfg, async () => ({ stopReason: "guardrail_intervened", $metadata: {} }) as never);
    await expect(p.extract(image, "go")).rejects.toBeInstanceOf(UnreadableImageError);
  });
});

describe("GroqExtractor", () => {
  const cfg = { modelId: "qwen/qwen3.8-27b", getApiKey: async () => "test-key" };
  const reply = (status: number, body: unknown) => async () =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  it("forces the tool call and parses its arguments", async () => {
    let sentBody: Record<string, unknown> = {};
    const p = new GroqExtractor(cfg, async (_url, init) => {
      sentBody = JSON.parse(String(init.body)) as Record<string, unknown>;
      return reply(200, {
        choices: [{ message: { tool_calls: [{ function: { name: "record_prescription", arguments: '{"items":[]}' } }] } }],
      })();
    });
    expect(await p.extract(image, "go")).toEqual({ items: [] });
    expect(sentBody).toMatchObject({ temperature: 0, tool_choice: { function: { name: "record_prescription" } } });
  });
  it("429 → ThrottledError", async () => {
    const p = new GroqExtractor(cfg, reply(429, { error: { message: "rate limit" } }));
    const err = await p.extract(image, "go").catch((e: unknown) => e);
    expect((err as Error).name).toBe("ThrottledError");
  });
});
