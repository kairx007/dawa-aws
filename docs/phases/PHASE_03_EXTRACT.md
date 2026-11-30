# Phase 03 — Extract λ: Bedrock vision + Guardrails  (2.5 h)

## Goal
Given an S3 key of a prescription photo, return a validated list of medicines with confidence.
Reach ≥ 80% correct brand/salt extraction on `samples/`.

## Prerequisites
Phase 01 (bucket), Phase 00 (BEDROCK_MODEL_ID, samples + expected.json).

## Files
```
infra/lib/guardrail.ts               bedrock.CfnGuardrail + CfnGuardrailVersion
functions/src/extract/handler.ts
functions/src/extract/prompt.ts      system prompt + tool schema
functions/src/extract/postprocess.ts normalise brand names, dose parsing, confidence rules
functions/test/extract.postprocess.test.ts
data/scripts/eval_extract.ts         runs extract on every sample, compares with expected.json, prints accuracy
```

## Specification
### Handler I/O (called by Step Functions, not HTTP)
Input `{ key: string, lang: string, pin?: string }` → Output `{ key, lang, pin, items: ExtractedItem[] }`
or throws `UnreadableImageError` (Step Functions maps it to HTTP 422).

`ExtractedItem` (zod, in shared):
```ts
{ brandAsWritten: string; brand: string | null;
  salts: { name: string; strengthMg: number | null }[];
  form: 'tab'|'cap'|'syr'|'inj'|'cream'|'oint'|'drops'|'inhaler'|'other';
  release: 'ir'|'mr'|'dr'; dosesPerDay: number | null; durationDays: number | null;
  confidence: number /* 0..1 */ }
```

### Bedrock call
- `@aws-sdk/client-bedrock-runtime` `ConverseCommand` with `modelId = BEDROCK_MODEL_ID`.
- Message content: `[{ image: { format: 'jpeg'|'png'|'webp', source: { bytes } } }, { text: USER_PROMPT }]`.
- Force structured output with a tool: `toolConfig: { tools: [{ toolSpec: { name: 'record_prescription',
  inputSchema: { json: <JSON schema of { items: ExtractedItem[] }> } } }], toolChoice: { tool: { name: 'record_prescription' } } }`.
- `inferenceConfig: { temperature: 0, maxTokens: 1500 }`.
- `guardrailConfig: { guardrailIdentifier: GUARDRAIL_ID, guardrailVersion: GUARDRAIL_VERSION }`.
- Read the `toolUse.input` block, validate with zod; on validation failure retry ONCE with the error message appended.

### Providers (bedrock | groq)
The AWS Free plan currently blocks Bedrock (`Operation not allowed`), Textract and Translate, so extraction
supports two providers behind `functions/src/extract/providers/types.ts → VisionExtractor`:

| | `bedrock` (default) | `groq` (fallback) |
|---|---|---|
| Call | Converse + forced tool + `guardrailConfig` | `chat/completions` + forced function call |
| Model | `bedrockModelId` context (inference profile, default `au.anthropic.claude-sonnet-5-5`) | `groqModelId` context (default `qwen/qwen3.8-27b`, Preview) |
| Safety | Bedrock Guardrail + strict schema + post-processing | strict schema + post-processing (no free text can pass) |
| Secret | none | API key in SSM SecureString `groqApiKeyParam` (default `/dawa-saathi/groq-api-key`) |
| Infra | Guardrail + version, Bedrock IAM | `ssm:GetParameter` on the one parameter |
| Free limits | credits (paid plan) | measured 2026-11-30: 1,000 req/day, 8,000 tokens/min ≈ 4 scans/min (~1,700 tokens/scan) |

Groq trial on a fictional typed-handwriting prescription: all 4 medicines, strengths and doses correct in
~3.5 s, but the raw model said `dr` for "Glycomet SR" — post-processing now derives release/form from the
written text, so the result is `metformin:500#tab#mr`.

```bash
# Groq (works on the Free plan). A human stores the key once:
aws ssm put-parameter --region ap-southeast-2 --name /dawa-saathi/groq-api-key --type SecureString --value '<key>'
bunx cdk deploy -c extractProvider=groq -c alertEmail=<you> -c allowedOrigins='["http://localhost:3000"]'

# Bedrock (after upgrading to the paid plan and enabling model access):
bunx cdk deploy -c extractProvider=bedrock -c bedrockModelId=au.anthropic.claude-sonnet-5-5 -c alertEmail=<you> ...
```

### System prompt (prompt.ts) — key instructions
- You read Indian doctors' prescriptions. Extract only medicines (ignore diagnosis, vitals, patient details).
- Indian conventions: `1-0-1` = morning-night, `OD/BD/TDS/QID/HS/SOS`, `Tab/Cap/Syp/Inj`, `x 5 days`, `1 month`.
- If the brand is known to you, give its salts and strengths; if unsure, set `confidence` < 0.6.
- Never guess a medicine that is not written. Never give medical advice. Never output patient names.
- Return everything via the `record_prescription` tool.

### Post-processing
- Lowercase/trim salts; map aliases via `shared/saltAliases`.
- `dosesPerDay` from dose text if the model left it null.
- Confidence downgrade: −0.2 if any strength is null; −0.2 if brand not found in DynamoDB brand list (checked later in Phase 04, so just mark `brandKnown` there).

### Guardrail (guardrail.ts)
- `CfnGuardrail` name `dawa-saathi-guardrail`:
  - Denied topic **MedicalAdvice**: "Advice to start, stop, change or replace a medicine or its dose, or a diagnosis."
    Examples: "Can I stop my BP tablet?", "Should I take 2 tablets instead of 1?"
  - Sensitive information: `NAME` → ANONYMIZE, `PHONE` → ANONYMIZE, `EMAIL` → ANONYMIZE.
  - Blocked input/output messaging: "I can only help compare medicine prices. Please ask your doctor or pharmacist."
- `CfnGuardrailVersion` → output `GuardrailId`, `GuardrailVersion`; pass to the extract λ env.

### IAM (common pitfall)
- `bedrock:InvokeModel` on the inference-profile ARN **and** the underlying foundation-model ARNs in all
  regions the profile routes to (`arn:aws:bedrock:*::foundation-model/*` is acceptable for a hackathon).
- `bedrock:ApplyGuardrail` on the guardrail ARN. `s3:GetObject` on `rx-images/*`.
- Timeout 25 s, memory 1024 MB.

## Commands
```bash
cd infra && bunx cdk deploy && cd ..
bun data/scripts/eval_extract.ts   # uploads each sample, invokes extract λ directly, prints accuracy table
# if `sharp` fails to load under Bun, run this one script with Node: npx tsx data/scripts/eval_extract.ts
```

## Prompt for your AI coding agent
```
Read CLAUDE.md, docs/API_CONTRACT.md, docs/DATA_MODEL.md. Implement Phase 03 from
docs/phases/PHASE_03_EXTRACT.md: the Bedrock Guardrail in CDK, the extract Lambda using the
Bedrock Converse API with an image block and a forced tool 'record_prescription' whose JSON
schema matches ExtractedItem (define the zod schema in shared and derive the JSON schema with
zod-to-json-schema), temperature 0, guardrailConfig, one retry on zod failure, and IAM for the
APAC inference profile. Then write data/scripts/eval_extract.ts that runs every image in samples/
against expected.json and prints per-image and overall accuracy. Iterate on prompt.ts until
accuracy ≥ 80%. Never log full model output containing patient details.
```

## Acceptance tests
- [ ] `eval_extract.ts` prints ≥ 80% brand-or-salt accuracy across samples.
- [ ] Average latency < 10 s per image (log it).
- [ ] A blank/non-prescription image → `UnreadableImageError`.
- [ ] Guardrail visible in Bedrock console; test "Can I stop my BP tablet?" in the console → blocked.
- [ ] Commit.

## Pitfalls
- Image > 3.75 MB or > 8000 px is rejected — the frontend compresses; the eval script must too (use `sharp`).
- Wrong model ID (base ID vs inference profile) → `ValidationException`.
- Guardrail ANONYMIZE can also mask doctor names in output — that's fine.
