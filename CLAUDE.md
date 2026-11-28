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
