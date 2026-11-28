# Dawa Saathi — project context for AI coding agents

Read this file fully before writing any code. Then read the phase file you
were asked to implement in `docs/phases/`, plus `docs/API_CONTRACT.md` and
`docs/DATA_MODEL.md`. Implement only that phase. Stop when its acceptance
tests pass and report what you did.

## What we are building
A mobile-first web app for Indian patients and caregivers. The user photographs
a (often handwritten) doctor's prescription. The system:
1. reads each medicine (brand, salts, strength, form, dosage) with Amazon Bedrock (Claude vision),
2. matches each brand to a Jan Aushadhi (PMBJP) generic with the SAME salts, strength and form
   — via a database lookup, never via the model's imagination,
3. computes the saving per month and per year,
4. says the result aloud in Hindi (Polly) and shows text in the user's language (Translate),
5. lists the nearest Jan Aushadhi Kendras for the user's PIN code.

Hackathon: Campus to Cloud Hackathon sponsored by AWS (Techfest IIT Bombay).
Submission deadline: 30 Nov 2026, 11:59 PM IST. Judging: Bharat impact 30%,
working AWS build 25%, innovation 25%, demo & storytelling 20%.

## Hard rules (never break these)
- Region: `ap-south-1` (Mumbai). Everything must run on the AWS Free Tier / free-plan credits.
- No user authentication. No login screens. Protect the API with throttling instead.
- **Never produce medical advice.** No diagnosis, no dosage changes, no "stop/continue"
  guidance. The UI always shows: "Confirm with your pharmacist or doctor before switching."
- A generic is suggested ONLY when salts + strength + form + release type all match
  (see `docs/DATA_MODEL.md` → saltKey). Partial matches are shown as "No exact generic found".
- Prescription images and audio are deleted after 24 h (S3 lifecycle). Scan records expire after 30 days (DynamoDB TTL).
- No secrets in the repo. Config comes from environment variables / CDK context.
- TypeScript strict mode everywhere. Bun for local tooling; Node.js 22 runtime in Lambda (no `Bun.*` APIs in Lambda code). AWS SDK for JavaScript v3 only.
- Validate every external input and every model output with `zod`.

## AWS rules (derived from docs/ARCHITECTURE.md + phase specs — follow when touching infra/ or functions/)

### Account, region, cost
- **Deploy region is always `ap-south-1`.** The local `default` CLI profile is set to `ap-southeast-2`
  (for the AWS Agent Toolkit), so never rely on the profile region: `infra/bin/app.ts` hardcodes
  `region: "ap-south-1"`, and any raw `aws` CLI call against project resources must pass `--region ap-south-1`.
  Bootstrap once with `bunx cdk bootstrap aws://<ACCOUNT_ID>/ap-south-1`.
- One stack only: `DawaSaathiStack`. All resources defined in CDK — no console-created resources
  (except Bedrock model access, which is console-only). No ClickOps fixes; change the code and redeploy.
- Stay inside Free Tier / credits: on-demand DynamoDB, no NAT gateways, no VPC for Lambdas, no provisioned
  concurrency, no RDS/OpenSearch/ElastiCache, no Kendra/SageMaker endpoints. Ask before adding any new paid service.
- Budgets: $20 monthly with alerts (50% / 100% in Phase 01, $10 + $20 by Phase 09). Never remove them.
- Hackathon convenience: bucket and table use `removalPolicy: DESTROY` (+ `autoDeleteObjects`). Never run
  `cdk destroy` or delete stateful resources without the user's explicit confirmation.

### IAM (least privilege)
- Grant with CDK helpers scoped to the narrowest resource: `table.grantReadData` / `grantReadWriteData`,
  `bucket.grantRead(fn, "rx-images/*")`, `bucket.grantReadWrite(fn, "audio/*")`, etc. No `*` actions.
- Per-function permissions (only these):
  | Lambda | Permissions |
  |---|---|
  | upload-url | `s3:PutObject` on `rx-images/*` (for presigning) |
  | extract | `s3:GetObject` on `rx-images/*`; `bedrock:InvokeModel` on the inference-profile ARN **and** `arn:aws:bedrock:*::foundation-model/*`; `bedrock:ApplyGuardrail` on the guardrail ARN |
  | match-price | DynamoDB read (catalog) + `PutItem` (scan record) |
  | speak | `polly:SynthesizeSpeech`, `translate:TranslateText`, `s3:PutObject/GetObject` on `audio/*` |
  | kendras | DynamoDB read only |
  | etl-loader | `s3:GetObject` on `raw-data/*`, DynamoDB `BatchWriteItem` |
- API Gateway invokes the state machine with `states:StartSyncExecution` on that one state machine only.
- Never create IAM users or long-lived access keys from code. Never ask for, print, or store credentials.

### Compute (Lambda)
- All functions go through `makeFn()` in `infra/lib/lambda-defaults.ts`: `NodejsFunction`, `NODEJS_22_X`,
  `ARM_64`, 512 MB / 15 s (extract: 1024 MB / 25 s), X-Ray `ACTIVE`, log retention 1 week,
  esbuild `{ minify, sourceMap, format: ESM, target: 'node22' }`, `depsLockFilePath` → root `bun.lock`.
- Create AWS SDK clients **once at module scope** (outside the handler) for warm-start reuse.
- Config only via env vars from CDK (see table below). No hardcoded ARNs, bucket names or account IDs.
- Every handler is wrapped with Powertools logger/metrics/tracer from `functions/src/lib/powertools.ts`.

### API Gateway
- REST API `dawa-saathi-api`, stage `v1`, throttling **5 rps / burst 10**, tracing + metrics on.
- Routes: `POST /uploads`, `POST /scans` (→ Step Functions `StartSyncExecution`), `GET /kendras`, `GET /health`.
- CORS origins come from CDK context `allowedOrigins` (localhost + Amplify URL). Never `*` in production.
- Error shape everywhere: `{ "error": { "code", "message" } }` with codes
  `BAD_REQUEST | NOT_FOUND | THROTTLED | UNREADABLE_IMAGE | INTERNAL` (see `docs/API_CONTRACT.md`).

### Step Functions
- `StateMachineType.EXPRESS`, invoked synchronously; logging ALL + tracing on.
- Whole scan must finish **< 29 s** (API Gateway integration limit) — keep Lambda timeouts and retries within that.
- Retries: extract ×2 (backoff 2 s) on `Lambda.ServiceException`/throttling, `UnreadableImageError` → Fail
  `UNREADABLE_IMAGE`; match-price ×2; speak ×1 then Catch → return result without audio (never fail the scan for audio).

### Bedrock (AI reads, database decides)
- Use the **Converse API** with the **inference profile ID** from `BEDROCK_MODEL_ID` (not a base model ID).
- Force a tool schema for structured output, `temperature: 0`, `maxTokens ≤ 1500`, validate with zod, retry once on zod failure.
- **Every** Bedrock call carries `guardrailConfig` (`GUARDRAIL_ID` / `GUARDRAIL_VERSION`). Guardrail
  `dawa-saathi-guardrail` denies the MedicalAdvice topic and ANONYMIZEs NAME / PHONE / EMAIL.
- The model only extracts; generics come from DynamoDB by exact saltKey. Never let the model name a substitute.
- Images sent to Bedrock: ≤ 1 MB, long edge ≤ 1568 px.

### Data (S3 + DynamoDB)
- One S3 bucket: `BLOCK_ALL` public access, SSE-S3, `enforceSSL`. Prefixes: `rx-images/` and `audio/` expire
  after **1 day**, `raw-data/` kept. Browser access only via pre-signed URLs (PUT 5 min, GET 1 h).
- One DynamoDB table `DawaSaathiTable`: on-demand, `PK`/`SK`, GSI1 (salt lookup), GSI2 (PIN prefix), TTL attr `ttl`.
  Scan records set `ttl = now + 30 days`. Use only the access patterns in `docs/DATA_MODEL.md`; no `Scan` operations
  in request paths (the ETL may batch-write).
- Polly: neural `Kajal` (hi-IN), fallback standard `Aditi`. Translate only text without numbers; insert rupee figures after.

### Observability & privacy
- Logs contain ids, counts and timings only — **never** prescription text, medicine lists tied to a person, names,
  phone numbers or image contents.
- Custom metrics (namespace `DawaSaathi`): `ScanCompleted`, `MonthlySavingRupees`, `MatchRate`.
- Dashboard `DawaSaathi-Impact` + SNS email alarms: API 5XX > 5 / 5 min, state machine ExecutionsFailed > 3 / 5 min.

### Working with AWS from an agent
- Run `bunx cdk synth` (and `bun test`) before any deploy; show the user `cdk diff` and ask before `cdk deploy`.
- Read-only `aws` CLI calls (describe/list/get, logs) are fine; any create/update/delete outside CDK needs user approval.

## Tech stack
| Layer | Choice |
|---|---|
| Frontend | Next.js 15 (App Router) + TypeScript, `output: 'export'` (static), Tailwind CSS, shadcn/ui |
| Hosting | AWS Amplify Hosting (connected to GitHub, app root `web/`) |
| API | Amazon API Gateway (REST), stage `v1`, throttling 5 rps / burst 10 |
| Compute | AWS Lambda, Node.js 22, TypeScript, bundled with esbuild via CDK `NodejsFunction` |
| Orchestration | AWS Step Functions **Express** (synchronous) for the scan pipeline |
| AI | Amazon Bedrock Converse API (Claude vision model) + Bedrock Guardrails, Amazon Translate, Amazon Polly |
| Data | Amazon DynamoDB (single table, on-demand, TTL), Amazon S3 (one bucket, prefixes) |
| Scheduling | Amazon EventBridge Scheduler (weekly data refresh) |
| Observability | Powertools for AWS Lambda (TypeScript): logger, metrics, tracer → CloudWatch + X-Ray |
| IaC | AWS CDK v2 in TypeScript (one stack: `DawaSaathiStack`) |
| Runtime / tooling | **Bun 1.x** — package manager (`bun install`, `bun.lock`), script runner (`bun file.ts`), test runner (`bun test`). Lambdas are bundled by CDK (esbuild) and run on the **Node.js 22** Lambda runtime — Lambda has no native Bun runtime, so never use Bun-only APIs (`Bun.*`, `bun:sqlite`) in `functions/` or `shared/`. |
| Tests | `bun test` (Jest-compatible: `import { describe, it, expect } from "bun:test"`) |
| Fuzzy matching | `fastest-levenshtein` (or `fuse.js`) in memory |

## Repository layout (Bun workspaces)
```
/
├─ CLAUDE.md                 ← this file
├─ package.json              ← workspaces: ["shared","functions","infra","web"]
├─ tsconfig.base.json
├─ shared/                   ← zod schemas + TS types used by web AND functions
│  └─ src/{schemas.ts, saltKey.ts, money.ts, index.ts}
├─ functions/                ← one folder per Lambda
│  └─ src/
│     ├─ upload-url/handler.ts
│     ├─ kendras/handler.ts
│     ├─ extract/handler.ts      (+ prompt.ts)
│     ├─ match-price/handler.ts  (+ matcher.ts)
│     ├─ speak/handler.ts        (Translate + Polly → S3 → signed URL)
│     ├─ etl-loader/handler.ts   (+ parsers/)
│     └─ lib/{ddb.ts, s3.ts, http.ts, powertools.ts}
├─ infra/                    ← CDK app
│  ├─ bin/app.ts
│  └─ lib/{stack.ts, api.ts, workflow.ts, data.ts, observability.ts, guardrail.ts}
├─ web/                      ← Next.js app
├─ data/                     ← CSV inputs + scripts (raw/, clean/, scripts/)
├─ samples/                  ← test prescription images (no real names!)
└─ docs/                     ← specs + phases
```

## Environment variables (Lambdas get these from CDK)
| Name | Used by | Example |
|---|---|---|
| `TABLE_NAME` | all | `DawaSaathiTable` |
| `BUCKET_NAME` | upload-url, extract, speak, etl-loader | `dawa-saathi-<account>-ap-south-1` |
| `BEDROCK_MODEL_ID` | extract | copy the **inference profile ID** from Bedrock console (APAC Claude vision model). Fallback: an Amazon Nova vision model ID |
| `GUARDRAIL_ID`, `GUARDRAIL_VERSION` | extract | from CDK output |
| `POLLY_VOICE` | speak | `Kajal` (neural, hi-IN); fallback `Aditi` (standard) |
| `ALLOWED_ORIGIN` | all HTTP Lambdas | Amplify URL, plus `http://localhost:3000` in dev |
| `POWERTOOLS_SERVICE_NAME` | all | `dawa-saathi` |
| `POWERTOOLS_METRICS_NAMESPACE` | all | `DawaSaathi` |
| `NEXT_PUBLIC_API_URL` | web | API Gateway invoke URL ending in `/v1` |
| `NEXT_PUBLIC_USE_MOCK` | web | `1` = use fixture JSON instead of the API |

## Commands
```bash
bun install                         # root, installs all workspaces (commit bun.lock)
bun test                            # all unit tests (shared + functions)
bun test --cwd shared               # only saltKey/money tests
cd infra && bunx cdk deploy         # deploy backend
bun run --cwd web dev               # Next.js on http://localhost:3000
bun run --cwd web build             # static export into web/out
bun data/scripts/<script>.ts        # run any TypeScript script directly
```

## Coding conventions
- Small pure functions; side effects (AWS calls) only in handlers or `lib/`.
- Every Lambda handler: parse input with zod → do work → return typed output. On error,
  log with Powertools logger and return a typed error (`{ error: { code, message } }`).
- HTTP Lambdas return CORS headers using `lib/http.ts` helpers (`ok()`, `badRequest()`, `serverError()`).
- Money is stored as **integer paise** internally; format to rupees only in UI/text.
- No `any`. No default exports in `shared/` and `functions/`.
- Commit after every phase: `git commit -m "phase NN: <summary>"`.

## Phase list
See `docs/phases/README.md`. Do phases in order; each phase lists its prerequisites.
