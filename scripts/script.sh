#!/usr/bin/env bash
# =============================================================================
#  setup_phases.sh — generates the Dawa Saathi build-plan pack for AI coding.
#
#  Creates (inside TARGET_DIR, default: current directory):
#    CLAUDE.md                      project context every AI agent reads first
#    docs/ARCHITECTURE.md           components, flow, decisions
#    docs/API_CONTRACT.md           every endpoint, request/response JSON
#    docs/DATA_MODEL.md             DynamoDB items, saltKey spec, CSV formats
#    docs/phases/PHASE_00 … _11     one detailed file per build phase
#    docs/phases/README.md          phase index + timeline
#
#  Usage:
#    bash setup_phases.sh                    # write into current directory
#    bash setup_phases.sh ~/code/dawa-saathi # write into a project folder
#    PRODUCT_NAME="Parchi" bash setup_phases.sh .   # rename the product
#    bash setup_phases.sh . --force          # overwrite existing files
# =============================================================================
set -euo pipefail

TARGET_DIR="${1:-.}"
FORCE="no"
for arg in "$@"; do [[ "$arg" == "--force" ]] && FORCE="yes"; done
[[ "$TARGET_DIR" == "--force" ]] && TARGET_DIR="."
PRODUCT_NAME="${PRODUCT_NAME:-Dawa Saathi}"

mkdir -p "$TARGET_DIR/docs/phases"
cd "$TARGET_DIR"

if [[ -f CLAUDE.md && "$FORCE" != "yes" ]]; then
  echo "CLAUDE.md already exists in $(pwd). Re-run with --force to overwrite." >&2
  exit 1
fi

write() { # write <path>  (content from stdin; __PRODUCT__ is replaced)
  local path="$1"
  mkdir -p "$(dirname "$path")"
  sed "s/__PRODUCT__/${PRODUCT_NAME//\//\\/}/g" >"$path"
  echo "  wrote $path"
}

echo "Generating build-plan pack for: $PRODUCT_NAME"
echo "Target: $(pwd)"

# =============================================================================
# CLAUDE.md — master context for AI coding agents
# =============================================================================
write CLAUDE.md <<'CLAUDE_EOF'
# __PRODUCT__ — project context for AI coding agents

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
CLAUDE_EOF

# =============================================================================
# docs/ARCHITECTURE.md
# =============================================================================
write docs/ARCHITECTURE.md <<'ARCH_EOF'
# __PRODUCT__ — Architecture

## Components and responsibilities
| Component | Responsibility |
|---|---|
| **Amplify Hosting** | Serves the static Next.js PWA (the live URL). Auto-deploys from GitHub. |
| **API Gateway (REST, stage v1)** | Single entry point. Routes `/uploads`, `/scans`, `/kendras`. Throttling 5 rps, burst 10. Request validation. CORS. |
| **upload-url λ** | Returns a 5-minute pre-signed S3 PUT URL for `rx-images/<uuid>.jpg`. |
| **Step Functions Express (scan-workflow)** | Synchronous pipeline: extract → match-price → speak. Retries + catch. Must finish < 29 s (API Gateway limit). |
| **extract λ** | Reads the image from S3, calls Bedrock Converse (vision) with a forced tool schema, validates with zod, returns items + confidence. |
| **match-price λ** | Builds saltKey per item, looks up generics in DynamoDB (exact, then fuzzy brand match), computes savings, writes the scan record. |
| **speak λ** | Builds the summary sentence, translates (Translate) if needed, synthesises Hindi audio (Polly), stores MP3 in `audio/`, returns a signed GET URL. |
| **kendras λ** | Returns nearest Jan Aushadhi Kendras for a PIN code (exact PIN, then same 3-digit prefix). |
| **etl-loader λ** | Weekly (EventBridge Scheduler) + manual: reads CSVs from `raw-data/`, normalises, writes catalog + kendra items to DynamoDB. |
| **Bedrock Guardrails** | Denies medical-advice topics; anonymises names/phone numbers in model output. |
| **DynamoDB (single table)** | Catalog (generics + brands), Kendras, Scans (TTL). |
| **S3 (one bucket)** | `rx-images/` (24 h), `audio/` (24 h), `raw-data/` (kept). Block all public access. |
| **CloudWatch + X-Ray** | Logs, alarms, impact dashboard (rupees saved), tracing per scan. |
| **AWS Budgets** | Email alerts at $10 and $20. |
| **CDK** | Whole backend as code; `cdk deploy`. |

## Request flow (one scan)
1. PWA → `POST /v1/uploads` → upload-url λ → returns `{uploadUrl, key}`.
2. PWA → `PUT uploadUrl` (image goes straight to S3; compressed to ≤ 1 MB, long edge ≤ 1568 px).
3. PWA → `POST /v1/scans {key, lang, pin}` → API Gateway → Step Functions `StartSyncExecution`.
4. extract λ → Bedrock (vision + Guardrail) → items JSON.
5. match-price λ → DynamoDB lookups → savings → scan record saved.
6. speak λ → Translate + Polly → MP3 in S3 → signed URL.
7. Response → PWA shows results, plays audio. PWA → `GET /v1/kendras?pin=` for stores.
8. If the user edits low-confidence items: `POST /v1/scans {items, lang, pin}` (no key) → workflow skips extract.

## Key design decisions (for judges' Q&A)
- **AI reads, database decides.** The model only extracts text; substitutes come from the official PMBJP list by exact saltKey. No hallucinated medicines.
- **Serverless** — scales to zero, near-zero idle cost, no servers to patch.
- **Privacy** — no login, images auto-delete in 24 h, PII masked by Guardrails.
- **Bharat-first** — camera + voice output, Indian languages, works on low-end Android browsers.
- **Express workflow** — synchronous, cheap, visual in the console during the demo.

## Diagrams
See `dawa_saathi_architecture_detailed_landscape.png` and `dawa_saathi_system_design.png`.
ARCH_EOF

# =============================================================================
# docs/API_CONTRACT.md
# =============================================================================
write docs/API_CONTRACT.md <<'API_EOF'
# __PRODUCT__ — API contract (stage `v1`)

Base URL: `https://<api-id>.execute-api.ap-south-1.amazonaws.com/v1`
All requests/responses are JSON (`Content-Type: application/json`), except the S3 PUT.
All responses include CORS headers for `ALLOWED_ORIGIN`.
Error shape (every endpoint): `{ "error": { "code": "BAD_REQUEST" | "NOT_FOUND" | "THROTTLED" | "UNREADABLE_IMAGE" | "INTERNAL", "message": "..." } }`

---
## POST /v1/uploads
Request
```json
{ "contentType": "image/jpeg" }
```
`contentType` ∈ `image/jpeg | image/png | image/webp`.

Response 200
```json
{ "uploadUrl": "https://...s3...X-Amz-Signature=...", "key": "rx-images/2f6c...e1.jpg", "expiresIn": 300 }
```
Client then does `PUT uploadUrl` with header `Content-Type` equal to the requested type and the image bytes.

---
## POST /v1/scans
Request (photo flow)
```json
{ "key": "rx-images/2f6c...e1.jpg", "lang": "hi", "pin": "400076" }
```
Request (confirmed / edited items flow — skips extraction)
```json
{
  "lang": "hi",
  "pin": "400076",
  "items": [
    { "brand": "Glycomet SR", "salts": [{ "name": "metformin", "strengthMg": 500 }],
      "form": "tab", "release": "mr", "dosesPerDay": 2 }
  ]
}
```
`lang` ∈ `en | hi | mr | ta | te | bn` (default `hi`). `pin` optional, 6 digits.

Response 200
```json
{
  "scanId": "01JF3...",
  "lang": "hi",
  "items": [
    {
      "input": { "brandAsWritten": "Glycomet SR 500", "brand": "Glycomet SR",
                 "salts": [{ "name": "metformin", "strengthMg": 500 }],
                 "form": "tab", "release": "mr", "dosesPerDay": 2, "confidence": 0.91 },
      "status": "MATCHED",
      "saltKey": "metformin:500#tab#mr",
      "brandPrice": { "unitPaise": 470, "source": "brands.csv" },
      "generic": { "drugCode": "123", "name": "Metformin Hydrochloride Prolonged Release Tablets IP 500 mg",
                   "unitPaise": 100, "packSize": 10 },
      "monthlySavingPaise": 22200,
      "needsConfirmation": false
    }
  ],
  "totals": { "monthlyBrandPaise": 139000, "monthlyGenericPaise": 23500,
              "monthlySavingPaise": 115500, "yearlySavingPaise": 1386000 },
  "summaryText": "आप हर महीने लगभग ₹1,155 बचा सकते हैं।",
  "audioUrl": "https://...s3.../audio/01JF3....mp3?X-Amz-Signature=...",
  "disclaimer": "Confirm with your pharmacist or doctor before switching medicines."
}
```
`status` ∈ `MATCHED | NO_GENERIC | BRAND_PRICE_UNKNOWN | UNREADABLE`.
`needsConfirmation` = true when `confidence < 0.75` or the brand is unknown to the catalog.

Errors: 400 (validation), 422 `UNREADABLE_IMAGE` (no medicines found), 429 (throttled), 500.

---
## GET /v1/kendras?pin=400076&limit=5
Response 200
```json
{
  "pin": "400076",
  "matchType": "EXACT_PIN",
  "kendras": [
    { "id": "PMBJK00123", "name": "Jan Aushadhi Kendra - Powai", "address": "Shop 4, ..., Mumbai 400076",
      "pin": "400076", "district": "Mumbai Suburban", "state": "Maharashtra", "phone": "98xxxxxx",
      "mapsUrl": "https://www.google.com/maps/search/?api=1&query=Jan+Aushadhi+Kendra+400076" }
  ]
}
```
`matchType` ∈ `EXACT_PIN | NEARBY_PIN | NONE`.

---
## Shared zod schemas
Define all of the above in `shared/src/schemas.ts` and export the inferred types. Both
the Lambdas and the Next.js app import from `shared` — never redefine shapes.
API_EOF

# =============================================================================
# docs/DATA_MODEL.md
# =============================================================================
write docs/DATA_MODEL.md <<'DATA_EOF'
# __PRODUCT__ — Data model

## DynamoDB: single table `DawaSaathiTable` (on-demand)
Keys: `PK` (string), `SK` (string). TTL attribute: `ttl` (epoch seconds).
GSI1: `GSI1PK` / `GSI1SK` — find items by saltKey.
GSI2: `GSI2PK` / `GSI2SK` — find Kendras by PIN prefix.

| Entity | PK | SK | GSI1PK / GSI1SK | GSI2PK / GSI2SK | Attributes |
|---|---|---|---|---|---|
| Generic (PMBJP) | `SALT#<saltKey>` | `GENERIC#<drugCode>` | — | — | name, unitSize, packSize, mrpPaise, unitPaise, group |
| Brand | `BRAND#<brandNorm>` | `STR#<saltKey>` | `SALT#<saltKey>` / `BRAND#<brandNorm>` | — | brand, maker, packSize, mrpPaise, unitPaise, source, verifiedOn |
| Kendra | `PIN#<pin>` | `KENDRA#<id>` | — | `PIN3#<first3digits>` / `PIN#<pin>#<id>` | name, address, district, state, phone |
| Scan | `SCAN#<ulid>` | `META` | — | — | items, totals, lang, pin, createdAt, `ttl` (now + 30 d) |

Access patterns
1. Generics for a saltKey → Query `PK = SALT#<saltKey>`, `begins_with(SK, "GENERIC#")`, pick lowest `unitPaise`.
2. Brand by name → GetItem/Query `PK = BRAND#<brandNorm>`; if missing, fuzzy match against the in-memory brand list.
3. Other brands with same salt → Query GSI1 `GSI1PK = SALT#<saltKey>`.
4. Kendras by PIN → Query `PK = PIN#<pin>`; if empty, Query GSI2 `GSI2PK = PIN3#<first3>` and sort by |pin − target|.
5. Scan by id → GetItem `PK = SCAN#<id>, SK = META`.

## saltKey — the matching key (implement in `shared/src/saltKey.ts`, 100% unit-tested)
Format: `<salt1>:<mg1>+<salt2>:<mg2>#<form>#<release>`

Rules
1. **Salt names**: lowercase, trim, remove salt suffixes that don't change the molecule
   (`hydrochloride`, `hcl`, `sodium`, `potassium`, `besylate`, `besilate`, `maleate`, `mesylate`,
   `succinate`, `tartrate`, `calcium` *only when the base is in the alias table*), then apply aliases:
   `acetaminophen→paracetamol`, `amlodipine besylate→amlodipine`, `levothyroxine sodium→levothyroxine`,
   `atorvastatin calcium→atorvastatin`, `pantoprazole sodium→pantoprazole`, `glimepride→glimepiride` (common misspelling).
   Keep the alias table in `shared/src/saltAliases.ts`; extend it as you find cases.
2. **Strength → mg**: `mcg`/`µg` ÷ 1000, `g` × 1000, `mg` as is. Round to 3 decimals. Strip trailing zeros (`0.025`, `500`).
3. **Sort salts alphabetically**, join with `+`.
4. **Form** canonical: `tab` (tablet, tabs, tablet ip), `cap` (capsule), `syr` (syrup, suspension, oral liquid → `syr`),
   `inj` (injection, vial, ampoule), `cream`, `oint`, `drops`, `inhaler`, `other`.
5. **Release**: `mr` for SR / ER / XR / CR / PR / MR / prolonged / extended / sustained / modified release;
   `dr` for EC / DR / enteric coated / gastro-resistant; else `ir`.
6. Examples
   - Glycomet SR 500 → `metformin:500#tab#mr`
   - Glycomet-GP 1 → `glimepiride:1+metformin:500#tab#mr`
   - Telma-AM → `amlodipine:5+telmisartan:40#tab#ir`
   - Thyronorm 25 mcg → `levothyroxine:0.025#tab#ir`
   - Pan 40 → `pantoprazole:40#tab#dr`

## Money (implement in `shared/src/money.ts`)
- Store integer **paise**. `unitPaise = round(mrpPaise / packSize)`.
- `monthlyPaise = unitPaise × dosesPerDay × 30`. Default `dosesPerDay = 1` when unknown (flag it).
- Dose parsing: `1-0-1`→2, `1-1-1`→3, `0-0-1`→1, `OD`→1, `BD`/`BID`→2, `TDS`/`TID`→3, `QID`→4, `HS`→1, `SOS`→0 (exclude from monthly totals).
- Format with Indian grouping: `₹1,15,500` (use `Intl.NumberFormat('en-IN')`).

## S3 bucket layout (one bucket, block public access, SSE-S3)
| Prefix | Content | Lifecycle |
|---|---|---|
| `rx-images/` | uploaded prescription photos | expire after 1 day |
| `audio/` | Polly MP3s | expire after 1 day |
| `raw-data/` | `pmbjp_products.csv`, `kendras.csv`, `brands.csv` | keep |

## CSV formats (in `data/clean/`, uploaded to `raw-data/`)
`pmbjp_products.csv`
```
drug_code,generic_name,unit_size,mrp_rupees,group,salts,form,release
123,Metformin Hydrochloride Prolonged Release Tablets IP 500 mg,10's,10.00,Anti-diabetic,metformin:500,tab,mr
```
(`salts`,`form`,`release` are filled by the normaliser script; see Phase 02.)

`kendras.csv`
```
kendra_id,name,address,district,state,pin,phone
PMBJK00123,Jan Aushadhi Kendra - Powai,"Shop 4, ..., Mumbai",Mumbai Suburban,Maharashtra,400076,98xxxxxx
```

`brands.csv` (hand-curated, ~150 common chronic-care brands)
```
brand,maker,salts,form,release,pack_size,mrp_rupees,source,verified_on
Glycomet SR 500,USV,metformin:500,tab,mr,10,47.00,pack label,2026-11-29
```
`source` must be honest (pack label, pharmacy bill, public listing). Mark unverified rows `source=approx`.
DATA_EOF

# =============================================================================
# docs/phases/README.md — index + timeline
# =============================================================================
write docs/phases/README.md <<'IDX_EOF'
# __PRODUCT__ — Build phases

Do phases in order. Each phase ends with something that works and is committed.
If time runs out, cut from the "Cut first" column — never from Phases 01–07.

| # | Phase | Time box | Owner (suggested) | Cut first? |
|---|---|---|---|---|
| 00 | [Setup: accounts, tools, repo, data, samples](PHASE_00_SETUP.md) | 2 h | Lead | — |
| 01 | [Infra foundation (CDK: S3, DynamoDB, API, budgets)](PHASE_01_INFRA_FOUNDATION.md) | 2 h | Backend | — |
| 02 | [Data pipeline (normalise + etl-loader)](PHASE_02_DATA_PIPELINE.md) | 3 h | Data | — |
| 03 | [Extract λ (Bedrock vision + Guardrails)](PHASE_03_EXTRACT.md) | 2.5 h | Backend | — |
| 04 | [Match-price λ (saltKey matching + savings)](PHASE_04_MATCH_PRICE.md) | 2.5 h | Backend | — |
| 05 | [Speak λ + Step Functions + POST /scans](PHASE_05_WORKFLOW.md) | 2.5 h | Backend | audio (keep text) |
| 06 | [upload-url λ + kendras λ](PHASE_06_UPLOAD_KENDRAS.md) | 1.5 h | Backend | — |
| 07 | [Frontend (Next.js PWA)](PHASE_07_FRONTEND.md) | 5 h (parallel from Phase 01 using mocks) | Frontend | language picker |
| 08 | [Deploy frontend on Amplify + end-to-end test](PHASE_08_DEPLOY_E2E.md) | 1.5 h | Lead | — |
| 09 | [Hardening & observability](PHASE_09_HARDENING.md) | 2 h | Backend | dashboard polish |
| 10 | [Submission package](PHASE_10_SUBMISSION.md) | 3 h | Everyone | — |
| 11 | [Demo Day polish (after 5 Dec, only if shortlisted)](PHASE_11_DEMO_DAY.md) | 1–17 Dec | Everyone | — |

## Timeline (deadline 30 Nov 11:59 PM IST — submit by 9 PM)
- **29 Nov**: 00 → 01 → 02 → 03 (frontend dev starts 07 with mocks in parallel)
- **30 Nov morning**: 04 → 05 → 06
- **30 Nov afternoon**: 07 wired to real API → 08 → 09
- **30 Nov evening**: 10, submit by 9 PM

## How to use with an AI coding agent
For each phase, paste the "Prompt for your AI coding agent" block from the phase file.
The agent must read `CLAUDE.md`, `docs/API_CONTRACT.md`, `docs/DATA_MODEL.md` first.
After each phase: run its acceptance tests yourself, then `git commit`.
IDX_EOF

# =============================================================================
# PHASE 00 — Setup
# =============================================================================
write docs/phases/PHASE_00_SETUP.md <<'P00_EOF'
# Phase 00 — Setup: accounts, tools, repo, data, samples  (2 h)

## Goal
Everything needed to build exists: AWS access works, Bedrock answers, the monorepo
skeleton is in place, raw data is downloaded, and 10–15 test prescriptions are collected.

## Prerequisites
None.

## A. Accounts (do by hand — an AI agent cannot do these for you)
1. **AWS Builder Center**: create profile + alias, complete **student verification (SheerID)**.
2. **Techfest**: register team on techfest.org, note the Team ID. Only the team leader submits.
3. **AWS account** (free plan, sign in with the same Builder ID). Region: **ap-south-1 (Mumbai)**.
4. **Bedrock model access** (console → Bedrock → Model access):
   - Request access to an **Anthropic Claude vision-capable model** (fill the one-time Anthropic use-case form).
   - Also enable an **Amazon Nova** vision model as a fallback.
   - Console → Bedrock → *Cross-region inference* → copy the **APAC inference profile ID** for the Claude model.
     This is your `BEDROCK_MODEL_ID`.
5. **Budget**: Billing → Budgets → create a $20 monthly budget with an email alert (CDK also adds one in Phase 01).
6. Check Billing → Credits after the first Bedrock calls to confirm usage is drawn from credits.

## B. Local tools (macOS)
```bash
brew install awscli node@22 git jq     # Node is still needed: CDK CLI and esbuild run on it
brew install oven-sh/bun/bun           # or: curl -fsSL https://bun.sh/install | bash
bun --version                          # 1.x
bunx cdk --version                     # CDK v2 via bunx, no global install needed
aws configure sso          # or: aws configure  (IAM user access key) — you type the secrets, not the AI
aws sts get-caller-identity
aws configure set region ap-south-1
```
Quick Bedrock smoke test (replace MODEL_ID):
```bash
aws bedrock-runtime converse --region ap-south-1 \
  --model-id "$BEDROCK_MODEL_ID" \
  --messages '[{"role":"user","content":[{"text":"Reply with OK"}]}]'
```

## C. Repo skeleton (AI agent can do this part)
Create a GitHub repo `dawa-saathi` (public later, at submission). Then scaffold:
```
package.json            {"private":true,"workspaces":["shared","functions","infra","web"],
                          "scripts":{"test":"bun test"}}
tsconfig.base.json      strict, target ES2022, module NodeNext, moduleResolution NodeNext
.gitignore              node_modules, cdk.out, .next, out, .env*, *.log, data/raw/*.pdf
.editorconfig, .nvmrc   (22)
shared/                 package.json (name "@ds/shared"), src/index.ts, tests with bun:test
functions/              package.json (deps: @aws-sdk/client-*, @aws-lambda-powertools/*, zod, ulid, fastest-levenshtein; dev: @types/aws-lambda, @types/bun)
infra/                  `bunx cdk init app --language typescript` then move into workspace (delete its package-lock.json)
web/                    `bun create next-app web --ts --tailwind --app --eslint --src-dir --import-alias "@/*"`
bun.lock                committed (CDK bundling uses it as depsLockFilePath)
data/raw/ data/clean/ data/scripts/
samples/                (prescription photos; see E)
```

## D. Data download (by hand, ~30 min)
Save into `data/raw/`:
1. **PMBJP product list with MRP** — from the official Jan Aushadhi website (product list / price list,
   usually PDF or Excel). Note the URL and download date in `data/raw/SOURCES.md`.
2. **Jan Aushadhi Kendra list** — from the official website (store locator / Kendra list by state).
   For the hackathon, Maharashtra (or your state) is enough; full India if available.
3. **Brand price list**: start `data/clean/brands.csv` (format in `docs/DATA_MODEL.md`) with the
   top ~150 chronic-care brands (diabetes, BP, thyroid, cholesterol, acidity, cardiac).
   Verify at least the top 30 from pack labels / pharmacy bills. Mark the rest `source=approx`.

If any official file cannot be downloaded, stop and tell the team — Phase 02 depends on it.

## E. Test prescriptions (by hand)
Collect 10–15 real prescription photos (family/friends, with consent). **Blur or crop patient
names, phone numbers and doctor registration numbers before committing.** Save as
`samples/rx01.jpg … rx15.jpg` and write the expected medicines for each in `samples/expected.json`:
```json
{ "rx01.jpg": [{ "brand": "Glycomet SR 500", "saltKey": "metformin:500#tab#mr", "dosesPerDay": 2 }] }
```
This is the ground truth for Phase 03 accuracy testing.

## Prompt for your AI coding agent
```
Read CLAUDE.md. Implement Phase 00 section C only (repo skeleton) exactly as described in
docs/phases/PHASE_00_SETUP.md. Use Bun workspaces (bun install, bun.lock). Create shared/, functions/, infra/, web/,
data/, samples/ with the package.json files, tsconfig.base.json, .gitignore, .nvmrc.
Add one passing placeholder test (bun:test) to shared and functions. Remove any
package-lock.json files so bun.lock is the only lock file.
Do not create any AWS resources. Do not add real data. Finish by running `bun install`
and `bun test` at the repo root and show me the output.
```

## Acceptance tests
- [ ] `aws sts get-caller-identity` prints your account.
- [ ] Bedrock `converse` smoke test returns text.
- [ ] `bun install && bun test` at repo root passes; only `bun.lock` exists (no package-lock.json).
- [ ] `cd infra && bunx cdk synth` works (empty stack).
- [ ] `data/raw/` has the PMBJP list + Kendra list; `data/clean/brands.csv` has ≥ 30 verified rows.
- [ ] `samples/` has ≥ 10 anonymised images + `expected.json`.
- [ ] First commit pushed to GitHub.

## Pitfalls
- Bedrock "AccessDeniedException": model access not granted yet, or wrong region, or you used the
  base model ID instead of the **inference profile ID**.
- Don't let the AI agent run `aws configure` with keys — type credentials yourself.
P00_EOF

# =============================================================================
# PHASE 01 — Infra foundation
# =============================================================================
write docs/phases/PHASE_01_INFRA_FOUNDATION.md <<'P01_EOF'
# Phase 01 — Infra foundation (CDK)  (2 h)

## Goal
One CDK stack `DawaSaathiStack` in ap-south-1 that creates the bucket, table, REST API
skeleton, a health route, budgets, and shared Lambda defaults. Deployed with `cdk deploy`.

## Prerequisites
Phase 00 complete (AWS credentials, repo skeleton).

## Files
```
infra/bin/app.ts
infra/lib/stack.ts            composes the constructs below
infra/lib/data.ts             S3 bucket + DynamoDB table
infra/lib/api.ts              RestApi + /health + CORS + throttling (routes added in later phases)
infra/lib/lambda-defaults.ts  helper: makeFn(scope, id, entry, env) → NodejsFunction
infra/lib/observability.ts    Budgets (dashboard added in Phase 09)
functions/src/lib/http.ts     ok(), badRequest(), serverError() with CORS headers
functions/src/health/handler.ts
```

## Specification
### S3 bucket (`data.ts`)
- `s3.Bucket` with `blockPublicAccess: BLOCK_ALL`, `encryption: S3_MANAGED`, `enforceSSL: true`.
- Lifecycle rules: prefix `rx-images/` expire 1 day; prefix `audio/` expire 1 day.
- CORS rule for browser PUT: allowed methods `PUT`, `GET`; allowed origins from context
  `allowedOrigins` (default `["http://localhost:3000"]`, add Amplify URL in Phase 08); allowed headers `*`.
- `removalPolicy: DESTROY`, `autoDeleteObjects: true` (hackathon convenience).

### DynamoDB table (`data.ts`)
- `TableV2` or `Table`: name `DawaSaathiTable`, `PK`/`SK` strings, billing **on-demand**,
  `timeToLiveAttribute: 'ttl'`, point-in-time recovery off (free tier), `removalPolicy: DESTROY`.
- GSI1: `GSI1PK`/`GSI1SK`; GSI2: `GSI2PK`/`GSI2SK` (projection ALL).

### Lambda defaults (`lambda-defaults.ts`)
- `NodejsFunction`, `runtime: NODEJS_22_X`, `architecture: ARM_64`, `memorySize: 512`,
  `timeout: 15s` (extract: 25s), `tracing: ACTIVE`, log retention 1 week,
  bundling `{ minify: true, sourceMap: true, format: ESM, target: 'node22' }`,
  `depsLockFilePath: path.join(__dirname, '../../bun.lock')` (CDK otherwise searches for package-lock.json),
  `projectRoot: path.join(__dirname, '../..')`. Lambda **runtime stays Node.js 22** — Bun is local tooling only.
- Common env: `TABLE_NAME`, `BUCKET_NAME`, `POWERTOOLS_SERVICE_NAME`, `POWERTOOLS_METRICS_NAMESPACE`,
  `ALLOWED_ORIGIN`.

### API (`api.ts`)
- `apigateway.RestApi` name `dawa-saathi-api`, `deployOptions: { stageName: 'v1',
  throttlingRateLimit: 5, throttlingBurstLimit: 10, tracingEnabled: true, metricsEnabled: true }`.
- `defaultCorsPreflightOptions`: origins from context, methods `GET,POST,OPTIONS`, headers `Content-Type`.
- Route `GET /health` → health λ returning `{ ok: true, time }`.
- `CfnOutput` for `ApiUrl`, `BucketName`, `TableName`.

### Budgets (`observability.ts`)
- `budgets.CfnBudget` monthly COST $20, notifications at 50% and 100% ACTUAL to an email from
  context `alertEmail`.

### http.ts
```ts
export const ok = (body: unknown, status = 200) => ({ statusCode: status, headers: cors(), body: JSON.stringify(body) });
export const badRequest = (code: string, message: string) => ...; // 400
export const serverError = (message = 'Something went wrong') => ...; // 500
const cors = () => ({ 'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN ?? '*',
  'Access-Control-Allow-Headers': 'Content-Type', 'Content-Type': 'application/json' });
```

## Commands
```bash
cd infra
bunx cdk bootstrap aws://<ACCOUNT_ID>/ap-south-1
bunx cdk deploy -c alertEmail=you@example.com -c allowedOrigins='["http://localhost:3000"]'
curl "$API_URL/health"
```

## Prompt for your AI coding agent
```
Read CLAUDE.md and docs/DATA_MODEL.md. Implement Phase 01 exactly as specified in
docs/phases/PHASE_01_INFRA_FOUNDATION.md: CDK stack DawaSaathiStack (ap-south-1) with the S3
bucket (lifecycle 1 day on rx-images/ and audio/, block public access, CORS for PUT), the
DynamoDB single table with PK/SK, GSI1, GSI2, TTL 'ttl', on-demand billing, a REST API with
stage v1, throttling 5 rps / burst 10, CORS, a GET /health Lambda, a reusable makeFn helper
(NodejsFunction, Node 22, ARM64, X-Ray active, esbuild ESM), a $20 budget with email alerts,
and CfnOutputs ApiUrl, BucketName, TableName. Also write functions/src/lib/http.ts.
Use depsLockFilePath pointing at the root bun.lock. Run `bunx cdk synth` and fix all errors. Do not deploy; tell me the deploy command.
```

## Acceptance tests
- [ ] `bunx cdk deploy` succeeds; outputs ApiUrl, BucketName, TableName.
- [ ] `curl $API_URL/health` → `{"ok":true,...}` with `Access-Control-Allow-Origin` header.
- [ ] S3 console: bucket has 2 lifecycle rules and blocks public access.
- [ ] DynamoDB console: table has GSI1, GSI2, TTL on `ttl`.
- [ ] Budget visible in Billing → Budgets.
- [ ] `git commit -m "phase 01: infra foundation"`.

## Pitfalls
- Forgetting `cdk bootstrap` in ap-south-1 → deploy fails with "SSM parameter /cdk-bootstrap not found".
- `autoDeleteObjects` adds a custom-resource Lambda — that's fine.
P01_EOF

# =============================================================================
# PHASE 02 — Data pipeline
# =============================================================================
write docs/phases/PHASE_02_DATA_PIPELINE.md <<'P02_EOF'
# Phase 02 — Data pipeline: normalise + etl-loader  (3 h)

## Goal
The official PMBJP list, the Kendra list and `brands.csv` are cleaned into the CSV formats in
`docs/DATA_MODEL.md`, uploaded to `raw-data/`, and loaded into DynamoDB by `etl-loader λ`,
which also runs weekly via EventBridge Scheduler.

## Prerequisites
Phase 00 (raw files), Phase 01 (bucket + table deployed).

## Files
```
shared/src/saltKey.ts            buildSaltKey(), normaliseSaltName(), toMg(), canonicalForm(), canonicalRelease()
shared/src/saltAliases.ts
shared/src/money.ts              rupeesToPaise(), unitPaise(), dosesPerDay(), formatINR()
shared/test/saltKey.test.ts      ≥ 25 cases incl. all examples in DATA_MODEL.md
shared/test/money.test.ts
data/scripts/clean_pmbjp.ts      raw PDF/XLSX → data/clean/pmbjp_products.csv
data/scripts/clean_kendras.ts    raw → data/clean/kendras.csv (extract 6-digit PIN with /\b\d{6}\b/)
data/scripts/llm_normalise.ts    OPTIONAL: Bedrock batch to fill salts/form/release for rows the regex parser can't parse
data/scripts/upload_raw.sh       aws s3 cp data/clean/*.csv s3://$BUCKET/raw-data/
functions/src/etl-loader/handler.ts
functions/src/etl-loader/parsers.ts
functions/test/etl.test.ts
infra/lib/data-pipeline.ts       etl-loader fn + EventBridge Scheduler (weekly) + permissions
```

## Specification
### Cleaning PMBJP names (`clean_pmbjp.ts`)
- Convert PDF → text with `pdf-parse` (or read XLSX with `xlsx`). One row per product.
- Regex parse `generic_name` → salts with strengths (`(\d+(\.\d+)?)\s*(mg|mcg|g|µg)`), form keywords,
  release keywords. Combination products contain `+` or `and` between salts.
- Rows the parser can't handle → write to `data/clean/pmbjp_unparsed.csv`.
- OPTIONAL `llm_normalise.ts`: send unparsed names in batches of 50 to Bedrock with a strict JSON schema
  `{name, salts:[{name,strengthMg}], form, release}`; cache results in `data/clean/llm_cache.json`
  so it never re-runs; a human spot-checks 20 rows.
- Output must have `salts` as `name:mg;name:mg`, `form`, `release` canonical values from saltKey rules.

### etl-loader λ
- Input event: `{ "files": ["pmbjp_products.csv","kendras.csv","brands.csv"] }` (default all three).
- Streams each CSV from `s3://BUCKET/raw-data/`, parses with `csv-parse`, validates rows with zod
  (skip + count invalid rows, log first 20).
- Builds items per `docs/DATA_MODEL.md` (computes `saltKey`, `unitPaise`, GSI keys).
- Writes with `BatchWriteItem` in chunks of 25, retrying `UnprocessedItems` with backoff.
- Returns + logs counts: `{ generics, brands, kendras, invalid }`. Emits Powertools metric `EtlRowsLoaded`.
- Timeout 5 min, memory 1024 MB.

### Schedule (`data-pipeline.ts`)
- `scheduler.CfnSchedule` (or `aws-scheduler` L2 alpha) `cron(0 3 ? * SUN *)` Asia/Kolkata → invoke etl-loader.
- Grants: bucket read on `raw-data/*`, table write.

## Commands
```bash
bun data/scripts/clean_pmbjp.ts && bun data/scripts/clean_kendras.ts
bash data/scripts/upload_raw.sh
aws lambda invoke --function-name <EtlLoaderFnName> --payload '{}' --cli-binary-format raw-in-base64-out out.json && cat out.json
```

## Prompt for your AI coding agent
```
Read CLAUDE.md and docs/DATA_MODEL.md carefully. Implement Phase 02 from
docs/phases/PHASE_02_DATA_PIPELINE.md. Start with shared/src/saltKey.ts and money.ts and their
bun:test tests (all examples in DATA_MODEL.md must pass, plus edge cases: mcg, combination drugs,
SR/ER/XR → mr, EC/DR → dr, misspellings via aliases). Then the cleaning scripts for the files in
data/raw/ (inspect the actual file format first and show me 5 parsed rows before writing the
whole parser), then the etl-loader Lambda and the weekly EventBridge Scheduler in CDK.
Run all tests. Do not invent medicine prices — only use the files in data/.
```

## Acceptance tests
- [ ] `bun test --cwd shared` — all saltKey + money tests pass.
- [ ] `data/clean/pmbjp_products.csv` exists; ≥ 90% rows have `salts/form/release` filled.
- [ ] etl-loader invoke returns non-zero `generics`, `brands`, `kendras`, low `invalid`.
- [ ] DynamoDB: query `PK = SALT#metformin:500#tab#mr` returns ≥ 1 generic.
- [ ] DynamoDB: query `PK = PIN#<your PIN>` or GSI2 prefix returns Kendras.
- [ ] Scheduler visible in EventBridge → Schedules.
- [ ] Commit.

## Pitfalls
- PDF tables split rows across lines — inspect real output before writing regexes.
- MRP may be per strip of 10 or 15: always store `packSize` and compute per-unit price.
- Don't hold the whole CSV in memory if it's huge; stream it.
P02_EOF

# =============================================================================
# PHASE 03 — Extract
# =============================================================================
write docs/phases/PHASE_03_EXTRACT.md <<'P03_EOF'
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
P03_EOF

# =============================================================================
# PHASE 04 — Match & price
# =============================================================================
write docs/phases/PHASE_04_MATCH_PRICE.md <<'P04_EOF'
# Phase 04 — Match-price λ: saltKey matching + savings  (2.5 h)

## Goal
Given extracted (or user-confirmed) items, find the cheapest exact Jan Aushadhi generic for each,
compute monthly/yearly savings, flag items needing confirmation, and persist the scan.

## Prerequisites
Phase 02 (catalog loaded, saltKey + money in shared), Phase 03 (ExtractedItem schema).

## Files
```
functions/src/match-price/handler.ts
functions/src/match-price/matcher.ts     pure functions: resolveItem(), pickCheapestGeneric(), computeTotals()
functions/src/match-price/brandIndex.ts  loads all BRAND# items once per cold start; fuzzy lookup
functions/test/matcher.test.ts           ≥ 20 cases with an in-memory fake catalog
```

## Specification
### Handler I/O (Step Functions task)
Input `{ key?, lang, pin?, items: ExtractedItem[] }` → Output `ScanResult` without `summaryText`,
`audioUrl` (those are added by speak λ in Phase 05). See `docs/API_CONTRACT.md` for `ScanResult`.

### Algorithm per item
1. **Resolve salts**:
   a. If `brand` given → `brandNorm = lowercase, remove spaces/hyphens/dots, strip trailing strength`.
   b. Exact brand lookup in the brand index. If found → use the **catalog's** saltKey (trust DB over model).
   c. Else fuzzy: Levenshtein ratio ≥ 0.85 against all brand names → use that brand's saltKey, set `needsConfirmation = true`.
   d. Else build saltKey from the model's salts/form/release (`buildSaltKey`), `needsConfirmation = true`.
2. **Find generic**: Query `PK = SALT#<saltKey>`; pick lowest `unitPaise`. None → `status: NO_GENERIC`.
3. **Brand price**: from brand item. Unknown → `status: BRAND_PRICE_UNKNOWN` (still show the generic + its price).
4. **Saving**: `monthlySavingPaise = max(0, (brandUnit − genericUnit) × dosesPerDay × 30)`;
   `dosesPerDay` null → assume 1 and set `needsConfirmation = true`. `SOS` (0) → excluded from totals.
5. `needsConfirmation` also true if `confidence < 0.75`.
6. **Totals**: sums over `MATCHED` items; yearly = monthly × 12.
7. **Persist**: PutItem `SCAN#<ulid>/META` with items, totals, lang, pin, createdAt, `ttl = now + 30 days`.
8. **Metrics** (Powertools): `ScanCompleted` (count), `MonthlySavingRupees` (value), `MatchRate` (%), `ItemsPerScan`.

### Performance
- Brand index cached in module scope (cold start load via Query on a `TYPE#BRAND` GSI or a Scan
  filtered by `begins_with(PK,'BRAND#')` — catalog is small; acceptable for hackathon).
- Use `BatchGetItem`/parallel `Query` with `Promise.all` for items. Target < 1.5 s.

## Prompt for your AI coding agent
```
Read CLAUDE.md, docs/API_CONTRACT.md, docs/DATA_MODEL.md. Implement Phase 04 from
docs/phases/PHASE_04_MATCH_PRICE.md. Put all matching/saving logic in pure functions in
matcher.ts and test them with bun:test against an in-memory fake catalog (cover: exact brand,
fuzzy brand, unknown brand with model salts, combination drug, mcg strength, no generic,
unknown brand price, SOS dose, null dose, confidence < 0.75). Then the handler that queries
DynamoDB, persists the scan with TTL 30 days, and emits Powertools metrics. Wire it into CDK
with table read/write permissions. Never return a generic whose saltKey differs from the item's.
```

## Acceptance tests
- [ ] `bun test --cwd functions` — matcher tests pass.
- [ ] Direct invoke with `samples/expected.json` items → correct generics and non-zero savings for known brands.
- [ ] Scan item appears in DynamoDB with `ttl`.
- [ ] Metrics `ScanCompleted`, `MonthlySavingRupees` visible in CloudWatch → Metrics → DawaSaathi.
- [ ] Commit.

## Pitfalls
- Never compare strip price with unit price — always per unit.
- Combination drug with one salt missing must be `NO_GENERIC`, not a partial match.
P04_EOF

# =============================================================================
# PHASE 05 — Workflow
# =============================================================================
write docs/phases/PHASE_05_WORKFLOW.md <<'P05_EOF'
# Phase 05 — Speak λ + Step Functions Express + POST /v1/scans  (2.5 h)

## Goal
`POST /v1/scans` runs the full pipeline synchronously and returns the complete `ScanResult`
(including Hindi summary text and an audio URL) in < 15 s.

## Prerequisites
Phases 03 and 04 deployed.

## Files
```
functions/src/speak/handler.ts
functions/src/speak/templates.ts   per-language sentence templates (hi, en, mr, ta, te, bn)
infra/lib/workflow.ts              Express state machine + API route
```

## Specification
### speak λ
Input: `ScanResult` (from match-price). Output: same + `summaryText`, `audioUrl`, `disclaimer`.
- Build `summaryText` from a **template per language** with the rupee figure inserted after formatting
  (`formatINR`). Don't machine-translate numbers. Hindi example:
  `"आप हर महीने लगभग ₹{monthly} और साल में ₹{yearly} बचा सकते हैं। दवा बदलने से पहले अपने डॉक्टर या फार्मासिस्ट से पूछें।"`
- Use **Amazon Translate** (`TranslateTextCommand`, source `en`) only for languages without a template
  and for short per-medicine notes; keep numbers outside translated strings.
- **Polly** `SynthesizeSpeechCommand`: `Engine: 'neural'`, `VoiceId: POLLY_VOICE ('Kajal')`,
  `LanguageCode: 'hi-IN'`, `OutputFormat: 'mp3'`, `TextType: 'text'`. If the neural call fails, retry with
  `Engine: 'standard'`, `VoiceId: 'Aditi'`. Audio only for `hi` and `en` (Polly has no Marathi/Tamil voice);
  other languages: Hindi audio + translated text.
- Put MP3 to `audio/<scanId>.mp3`, return a pre-signed GET URL (1 h).
- Permissions: `polly:SynthesizeSpeech`, `translate:TranslateText`, `s3:PutObject/GetObject` on `audio/*`.

### State machine (workflow.ts) — `StateMachineType.EXPRESS`, logging ALL to CloudWatch, tracing on
```
Start
 └─ Choice "HasItems?"
     ├─ $.body.items is present  → Pass (reshape to {lang,pin,items})
     └─ else                     → Task extract λ  (Retry: Lambda.ServiceException, TooManyRequests ×2 backoff 2s;
                                                    Catch UnreadableImageError → Fail "UNREADABLE_IMAGE")
 └─ Task match-price λ  (Retry ×2)
 └─ Task speak λ        (Retry ×1; Catch → Pass that returns result without audio)
 └─ Succeed
```
Input from API Gateway arrives as `{ body: {...} }` — map with `InputPath`/`Parameters` accordingly.

### API route
- **Preferred**: `apigateway.StepFunctionsIntegration.startExecution(stateMachine)` on `POST /scans`
  (uses `StartSyncExecution` for Express). Add a request validator + JSON model for the body.
- Verify the response has the CORS header. **If CORS headers are missing or the output shape is wrapped
  awkwardly, fall back** to a thin `scan-start` λ (StartSyncExecution via SDK, returns `ok(output)` /
  maps `UNREADABLE_IMAGE` → 422). Either is acceptable; document which one you used in README.
- Keep total latency under API Gateway's 29 s limit (target < 15 s).

## Prompt for your AI coding agent
```
Read CLAUDE.md and docs/API_CONTRACT.md. Implement Phase 05 from docs/phases/PHASE_05_WORKFLOW.md:
the speak Lambda (language templates with formatted rupee amounts, Polly neural Kajal hi-IN with
standard Aditi fallback, MP3 to s3 audio/, pre-signed GET URL), the Express state machine with the
HasItems choice, retries and catches exactly as specified, and the POST /scans route via
StepFunctionsIntegration.startExecution. Test from a browser-like request (curl with Origin
header) that CORS headers are present; if not, implement the documented scan-start Lambda fallback.
Return the exact ScanResult JSON from docs/API_CONTRACT.md.
```

## Acceptance tests
```bash
# upload a sample by hand first:
aws s3 cp samples/rx01.jpg s3://$BUCKET/rx-images/test-rx01.jpg
curl -s -X POST "$API_URL/scans" -H 'Content-Type: application/json' -H 'Origin: http://localhost:3000' \
  -d '{"key":"rx-images/test-rx01.jpg","lang":"hi","pin":"400076"}' -D - | head -40
```
- [ ] 200 with full `ScanResult`, `summaryText` in Hindi, working `audioUrl` (opens and plays).
- [ ] Response headers include `Access-Control-Allow-Origin`.
- [ ] `items` flow (no key) skips extract (check execution graph in Step Functions console).
- [ ] Blank image → 422 `UNREADABLE_IMAGE`.
- [ ] Commit.
P05_EOF

# =============================================================================
# PHASE 06 — Upload + Kendras
# =============================================================================
write docs/phases/PHASE_06_UPLOAD_KENDRAS.md <<'P06_EOF'
# Phase 06 — upload-url λ + kendras λ  (1.5 h)

## Goal
The browser can get a pre-signed upload URL and look up nearby Kendras by PIN.

## Prerequisites
Phase 01, Phase 02 (Kendras loaded).

## Files
```
functions/src/upload-url/handler.ts
functions/src/kendras/handler.ts
functions/test/kendras.test.ts     sorting by PIN distance, limit, empty results
infra/lib/api.ts                   add POST /uploads, GET /kendras
```

## Specification
### POST /v1/uploads → upload-url λ
- Validate body `{ contentType: 'image/jpeg'|'image/png'|'image/webp' }`.
- Key: `rx-images/<uuid>.<ext>`. `@aws-sdk/s3-request-presigner` `getSignedUrl(PutObjectCommand{ContentType}, {expiresIn: 300})`.
- Permission: `s3:PutObject` on `rx-images/*` only.
- Response per API contract.

### GET /v1/kendras?pin=&limit= → kendras λ
- Validate `pin` = 6 digits, `limit` 1–10 (default 5).
- Query `PK = PIN#<pin>`. If < limit results → Query GSI2 `GSI2PK = PIN3#<first3>`; sort by
  `abs(Number(itemPin) − Number(pin))`; dedupe; take `limit`.
- `matchType` = `EXACT_PIN` / `NEARBY_PIN` / `NONE`.
- `mapsUrl` = Google Maps search URL built from name + address (URL-encoded). No API key needed.
- Permission: table read only.

## Prompt for your AI coding agent
```
Read CLAUDE.md and docs/API_CONTRACT.md. Implement Phase 06 from
docs/phases/PHASE_06_UPLOAD_KENDRAS.md: upload-url Lambda (zod-validated contentType, uuid key
under rx-images/, 5-minute pre-signed PUT, least-privilege IAM) and kendras Lambda (exact PIN
query then GSI2 prefix fallback sorted by PIN distance, limit, matchType, mapsUrl), with bun:test
tests for the kendras sorting logic, and add both routes to the REST API with request validation.
```

## Acceptance tests
```bash
R=$(curl -s -X POST "$API_URL/uploads" -H 'Content-Type: application/json' -d '{"contentType":"image/jpeg"}')
URL=$(echo "$R" | jq -r .uploadUrl); KEY=$(echo "$R" | jq -r .key)
curl -s -X PUT -H 'Content-Type: image/jpeg' --data-binary @samples/rx01.jpg "$URL" -o /dev/null -w '%{http_code}\n'   # 200
curl -s "$API_URL/kendras?pin=400076" | jq
```
- [ ] Upload returns 200 and the object appears in S3.
- [ ] Kendras returns results with correct `matchType`; invalid PIN → 400.
- [ ] Commit.
P06_EOF

# =============================================================================
# PHASE 07 — Frontend
# =============================================================================
write docs/phases/PHASE_07_FRONTEND.md <<'P07_EOF'
# Phase 07 — Frontend: Next.js PWA  (5 h, can start right after Phase 01 using mocks)

## Goal
A polished, mobile-first app: take/upload a prescription photo → see savings per medicine and
total → hear it in Hindi → find the nearest Kendra. Works with mocks first, then the real API.

## Prerequisites
Phase 00 (web/ scaffold). Shared schemas from Phases 03–04 (until then, copy the API contract JSON as fixtures).

## Files
```
web/next.config.ts                 output: 'export', images: { unoptimized: true }
web/public/manifest.json, icons    PWA (name, short_name, theme_color, icons 192/512)
web/src/app/layout.tsx             fonts (Noto Sans + Noto Sans Devanagari), metadata, lang attr
web/src/app/page.tsx               single-page flow with states (below)
web/src/lib/api.ts                 typed client: createUpload(), putImage(), createScan(), getKendras()
web/src/lib/mock.ts                fixtures: scan-result.json, kendras.json (when NEXT_PUBLIC_USE_MOCK=1)
web/src/lib/compress.ts            browser-image-compression: maxSizeMB 1, maxWidthOrHeight 1568, jpeg
web/src/lib/i18n.ts                UI strings for en, hi, mr, ta, te, bn
web/src/components/                Hero, LanguagePicker, PinInput, CaptureButton, ProgressSteps,
                                   ConfirmItems, ResultCard, MedicineRow, SavingsBanner,
                                   AudioPlayer, KendraList, Disclaimer, ErrorState
```

## Screens / states (one page, state machine in React)
1. **Home**: product name + one-line promise ("Same medicine. Lower price."), language picker
   (default हिंदी), optional PIN input (6 digits, saved in localStorage), big **"Scan prescription"** button
   (`<input type="file" accept="image/*" capture="environment">`) + "Upload from gallery".
2. **Preview**: thumbnail, "Use this photo" / "Retake".
3. **Processing**: progress steps with friendly copy — Uploading → Reading prescription → Finding generics →
   Calculating savings. Show elapsed seconds. Timeout message at 30 s.
4. **Confirm** (only if any `needsConfirmation`): editable rows (brand, strength, doses/day) for flagged items →
   "Recalculate" calls `POST /scans` with `items`.
5. **Results**:
   - **SavingsBanner**: "You can save ₹1,155 every month (₹13,860 a year)" in large type + audio play button.
   - **MedicineRow** per item: prescribed brand + price/month → Jan Aushadhi generic + price/month, salt + strength
     shown small, status chips (Matched / No generic / Price unknown / Please confirm).
   - **Disclaimer** always visible: "Confirm with your pharmacist or doctor before switching."
   - "Share" button (Web Share API: text summary).
6. **Kendras**: list of nearest stores (name, address, phone tap-to-call, "Directions" → mapsUrl, new tab).
7. **Error states**: unreadable image (tips: good light, flat page, full prescription in frame), network error, throttled.

## Design requirements
- Mobile-first (360 px wide), large tap targets (≥ 48 px), high contrast, Devanagari renders correctly.
- Accessible: labels on inputs, `aria-live` on progress and results, audio has visible controls.
- Lighthouse mobile: Performance ≥ 85, Accessibility ≥ 95.
- No analytics, no cookies, no login.

## API client rules
- Base URL `process.env.NEXT_PUBLIC_API_URL`. Validate every response with the shared zod schemas.
- `NEXT_PUBLIC_USE_MOCK=1` → return fixtures after a fake 2 s delay (lets frontend build in parallel).

## Prompt for your AI coding agent
```
Read CLAUDE.md and docs/API_CONTRACT.md. Implement Phase 07 from docs/phases/PHASE_07_FRONTEND.md
in web/: Next.js 15 App Router, static export, Tailwind + shadcn/ui, PWA manifest, the single-page
state machine (Home → Preview → Processing → Confirm → Results → Kendras + error states), image
compression before upload, typed API client validated with the shared zod schemas, a mock mode
(NEXT_PUBLIC_USE_MOCK=1) with fixtures copied from the API contract examples, i18n strings for
en/hi/mr/ta/te/bn, and the always-visible pharmacist disclaimer. Mobile-first, accessible, large
tap targets. Run `bun run --cwd web build` and fix all errors. Show me screenshots of each state in mock mode.
```

## Acceptance tests
- [ ] `NEXT_PUBLIC_USE_MOCK=1 bun run --cwd web dev` — whole flow works with fixtures on a phone-size viewport.
- [ ] With the real API URL: photo → results in < 20 s; audio plays; Kendras appear.
- [ ] `bun run --cwd web build` produces `web/out/`.
- [ ] Disclaimer visible on results in every language.
- [ ] Commit.
P07_EOF

# =============================================================================
# PHASE 08 — Deploy + E2E
# =============================================================================
write docs/phases/PHASE_08_DEPLOY_E2E.md <<'P08_EOF'
# Phase 08 — Deploy frontend on Amplify + end-to-end test  (1.5 h)

## Goal
A public live URL on Amplify Hosting that works end to end on a real phone.

## Prerequisites
Phases 05–07.

## Steps
1. Push to GitHub (repo can stay private until submission; Amplify can read private repos).
2. Amplify console → **Create new app → GitHub** → select repo/branch → **monorepo, app root `web`**.
3. Build settings — add `amplify.yml` at repo root:
   ```yaml
   version: 1
   applications:
     - appRoot: web
       frontend:
         phases:
           preBuild:
             commands:
               - curl -fsSL https://bun.sh/install | bash
               - export PATH="$HOME/.bun/bin:$PATH"
               - cd .. && bun install --frozen-lockfile && cd web
           build:
             commands:
               - export PATH="$HOME/.bun/bin:$PATH"
               - bun run build
         artifacts:
           baseDirectory: out
           files:
             - '**/*'
         cache:
           paths:
             - ../node_modules/**/*
   ```
4. Environment variables in Amplify: `NEXT_PUBLIC_API_URL=<ApiUrl ending /v1>`, `NEXT_PUBLIC_USE_MOCK=0`.
5. After first deploy, copy the Amplify URL (`https://main.<id>.amplifyapp.com`) and redeploy the backend
   with it allowed for CORS:
   ```bash
   cd infra && bunx cdk deploy -c allowedOrigins='["http://localhost:3000","https://main.<id>.amplifyapp.com"]'
   ```
   (Also updates the S3 bucket CORS for direct PUT uploads and `ALLOWED_ORIGIN` env.)
6. Optional: custom subdomain in Amplify (only if you already own a domain).

## End-to-end test script (`scripts/e2e.sh`)
Runs against the deployed API: health → upload → PUT → scan → kendras, prints timings and fails on any non-200.

## Prompt for your AI coding agent
```
Read CLAUDE.md. Implement Phase 08 from docs/phases/PHASE_08_DEPLOY_E2E.md: add amplify.yml for
the monorepo (app root web, artifacts web/out), make allowedOrigins CDK context drive API CORS,
S3 bucket CORS and the ALLOWED_ORIGIN Lambda env, and write scripts/e2e.sh that exercises
health → uploads → S3 PUT → scans → kendras against $API_URL with timings and non-zero exit on failure.
```

## Acceptance tests
- [ ] Amplify build green; live URL loads on a phone over 4G.
- [ ] Real prescription photo on the phone → savings + audio + Kendras.
- [ ] `bash scripts/e2e.sh` passes.
- [ ] No CORS errors in the browser console.
- [ ] Commit + tag `v0.9-live`.
P08_EOF

# =============================================================================
# PHASE 09 — Hardening
# =============================================================================
write docs/phases/PHASE_09_HARDENING.md <<'P09_EOF'
# Phase 09 — Hardening & observability  (2 h)

## Goal
The live app survives judges, bad inputs and Demo Day traffic; you can show impact numbers live.

## Checklist
### Safety & privacy
- [ ] Guardrail attached to every Bedrock call; test 5 medical-advice prompts → blocked.
- [ ] Disclaimer on every results screen and in the audio.
- [ ] Logs never contain raw prescription text or names (Powertools logger: log counts/ids only).
- [ ] S3 lifecycle verified (upload an object, check expiry rule applies), DynamoDB TTL enabled.

### Reliability
- [ ] Step Functions retries/catches tested (simulate Bedrock throttling by lowering a test quota or forcing an error flag).
- [ ] API throttling 5 rps / burst 10; frontend shows a friendly "busy, retry in a moment" on 429.
- [ ] Frontend handles: no camera permission, huge images, offline, timeouts.
- [ ] Cold-start check: first request after 15 min idle still < 20 s.

### Observability (`infra/lib/observability.ts`)
- [ ] CloudWatch **Dashboard `DawaSaathi-Impact`**: ScanCompleted (sum), MonthlySavingRupees (sum),
      MatchRate (avg), p50/p95 latency of POST /scans, Lambda errors, Step Functions failed executions.
- [ ] Alarms (SNS email): API 5XX > 5 in 5 min; state machine ExecutionsFailed > 3 in 5 min.
- [ ] X-Ray service map shows API → Step Functions → Lambdas → Bedrock/DynamoDB/S3.

### Cost
- [ ] Budget alerts at $10 and $20 confirmed; Billing → Credits shows Bedrock usage drawn from credits.
- [ ] Bedrock `maxTokens` capped (1500); images ≤ 1 MB.

### Accuracy
- [ ] Re-run `eval_extract.ts`; fix top 3 failure patterns (prompt tweaks, alias table, brand list additions).
- [ ] Spot-check 10 matches against the official PMBJP list by hand.

## Prompt for your AI coding agent
```
Read CLAUDE.md. Implement Phase 09 from docs/phases/PHASE_09_HARDENING.md: the CloudWatch
dashboard DawaSaathi-Impact and the two SNS alarms in CDK, friendly frontend handling for 429,
timeouts, offline and camera-permission errors, and a log audit making sure no prescription text
or names are logged. Then re-run data/scripts/eval_extract.ts and propose the top 3 fixes.
```
P09_EOF

# =============================================================================
# PHASE 10 — Submission
# =============================================================================
write docs/phases/PHASE_10_SUBMISSION.md <<'P10_EOF'
# Phase 10 — Submission package  (3 h — submit by 9 PM on 30 Nov)

## Required deliverables (one Google Drive folder, link pasted by the TEAM LEADER on techfest.org)
1. **Live prototype URL** (Amplify) — must stay up until Demo Day (17 Dec).
2. **Idea Brief** (PDF): problem, who it's for, how it works, impact. Reuse `dawa_saathi.pdf` pages 1.
3. **Build Summary** (PDF): AWS services used and why + architecture diagram. Reuse pages 2–3 + the landscape diagram.
   Update it to match what you actually built (remove anything not implemented).
4. **Code repository**: public GitHub link.
5. **Demo video** (< 3 min, MP4, uploaded to the Drive folder; also unlisted YouTube as backup).
6. Your **AWS Builder Center alias** and **idea title** in the submission form.

## README.md (repo root) sections
- One-line pitch + live URL + 30-second GIF
- Problem (with 2–3 cited numbers) · How it works (diagram) · AWS services table
- Safety & privacy design · Accuracy results (from eval) · Cost per scan
- Run locally / deploy (`bun install`, `cd infra && bunx cdk deploy`, `bun run --cwd web dev`, env vars) · Team

## Demo video script (≤ 2:50)
| Time | Scene |
|---|---|
| 0:00–0:20 | Hook: a real person's monthly medicine bill (₹1,400). "The same salts cost ₹235 at Jan Aushadhi — but nobody tells you." |
| 0:20–0:35 | Problem: 85% say healthcare cost is their top worry; 20,149 Kendras; handwritten brand-name prescriptions. |
| 0:35–1:35 | Live demo on a phone: photograph handwritten Rx → progress → savings banner → Hindi audio → medicine rows → nearest Kendra. |
| 1:35–2:05 | How it works: architecture diagram; Step Functions graph lighting up; "AI reads, database decides". |
| 2:05–2:30 | Safety: Guardrails refusing "Can I stop my BP tablet?"; images deleted in 24 h; no login. |
| 2:30–2:50 | Impact: CloudWatch dashboard total ₹ saved by test users; "why most Indian families should care"; live URL on screen. |

## Final checklist
- [ ] Live URL works in an incognito window on mobile data.
- [ ] Repo is public, has no secrets (`git log -p | grep -i -E "aws_secret|password"` returns nothing).
- [ ] PDFs updated to match the real build.
- [ ] Drive folder shared "Anyone with the link can view".
- [ ] Team leader submitted on techfest.org **before 9 PM**; screenshot of confirmation saved.
- [ ] Builder Center student verification shows **verified**.

## Prompt for your AI coding agent
```
Read CLAUDE.md and the whole repo. Write README.md exactly per the sections in
docs/phases/PHASE_10_SUBMISSION.md, using real numbers from data/scripts/eval_extract.ts output
and the CloudWatch metrics I paste. Then draft a 2:50 demo voice-over script following the
table, in simple English, with on-screen text suggestions. Do not claim features that are not implemented.
```
P10_EOF

# =============================================================================
# PHASE 11 — Demo Day
# =============================================================================
write docs/phases/PHASE_11_DEMO_DAY.md <<'P11_EOF'
# Phase 11 — Demo Day polish (1–17 Dec, only if shortlisted on 5 Dec)

## Priorities (in order)
1. **Real-world proof (Bharat Impact = 30%)**: run the app with 20–50 real patients / a local chemist /
   a Jan Aushadhi Kendra owner. Record total ₹ saved, quotes, and 2 short video testimonials (with consent).
2. **Accuracy**: grow `samples/` to 40+ prescriptions; target ≥ 90% extraction accuracy; expand `brands.csv` to 300+.
3. **Voice input**: Amazon Transcribe (hi-IN) — "speak your medicine names" for users without a clear photo.
4. **Refill reminders**: EventBridge Scheduler one-off schedules → SNS/SES email (SMS needs DLT registration in India).
5. **Map**: Amazon Location Service map of Kendras (geocode only your state to save credits).
6. **WhatsApp channel** (stretch): Meta Business API approval takes days — only start if approved early.

## Live demo (3 min) + Q&A (2 min)
- Rehearse 5 times with a timer. Have a **backup video** and a **pre-loaded result** if Wi-Fi fails.
- Keep 3 printed handwritten prescriptions for the live scan.
- Prepare answers: hallucination risk ("AI reads, DB decides"), medical liability (Guardrails + disclaimer +
  pharmacist confirmation), data source freshness (weekly ETL), cost per scan, scaling to 10 lakh users,
  business model (B2G with PMBJP, pharmacy referrals), why not just the Sugam app (photo + voice + savings).

## Keep it running
- Check Billing → Credits weekly; keep Bedrock usage low (no load tests on Bedrock).
- Don't redeploy breaking changes after 15 Dec; tag `v1.0-demo` on the build you present.
P11_EOF

echo
echo "Done. Files created under $(pwd):"
find CLAUDE.md docs -type f | sort | sed 's/^/  /'
echo
echo "Next: open docs/phases/README.md and start with PHASE_00_SETUP.md."
