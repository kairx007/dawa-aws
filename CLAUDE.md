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
- Region: `ap-southeast-2` (Sydney) — the only Region this AWS account (new AWS experience) may use;
  every other Region is denied by the account's SCP. Everything must run on the AWS Free Tier / free-plan credits.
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
- **Deploy region is always `ap-southeast-2`** (the account's assigned project Region; `ap-south-1` and others
  are blocked by SCP). `infra/bin/app.ts` hardcodes `region: "ap-southeast-2"` and the `default` CLI profile
  uses it too. Only the AWS Agent Toolkit / `aws-mcp` runs in `us-east-1` — never create project resources there.
  Bootstrap once with `bunx cdk bootstrap aws://<ACCOUNT_ID>/ap-southeast-2`.
- Bedrock in this Region: use an `au.` or `apac.` cross-region inference profile ID for `BEDROCK_MODEL_ID`
  (list with `aws bedrock list-inference-profiles --region ap-southeast-2`). Verify Polly voice availability
  (`Kajal` neural, hi-IN) in this Region before relying on it; fall back to `Aditi` standard.
- Data residency: prescriptions are processed in Australia, not India. Mention this honestly if asked; the
  stack moves to `ap-south-1` by changing one line in `infra/bin/app.ts` on an account that allows it.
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
  | extract | `s3:GetObject` on `rx-images/*`; bedrock: `bedrock:InvokeModel` on the inference-profile ARN **and** `arn:aws:bedrock:*::foundation-model/*`, `bedrock:ApplyGuardrail` on the guardrail ARN; groq: `ssm:GetParameter` on the key parameter only |
  | match-price | DynamoDB read (catalog) + `PutItem` (scan record) |
  | speak | `polly:SynthesizeSpeech`, `s3:PutObject/GetObject` on `audio/*` (no Translate: templates for all languages) |
  | scan-start | `states:StartSyncExecution` on the scan state machine only |
  | kendras | DynamoDB read only |
  | etl-loader | `s3:GetObject` on `raw-data/*`, DynamoDB `BatchWriteItem` |
- `POST /scans` → `scan-start` λ, which calls the state machine with `states:StartSyncExecution` on that one state machine only (see README → Architecture decisions).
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

### Extraction providers (AI reads, database decides)
- The extract Lambda has two providers behind one `VisionExtractor` interface, chosen by CDK context
  `extractProvider` → env `EXTRACT_PROVIDER`:
  - `bedrock` (default, target for judging): rules below.
  - `groq` (fallback while the AWS Free plan blocks Bedrock): Groq OpenAI-compatible API, vision model from
    `GROQ_MODEL_ID` (default `qwen/qwen3.8-27b`), forced function call, `temperature: 0`. The API key lives only in
    the SSM SecureString named by `GROQ_API_KEY_PARAM` (created by a human with `aws ssm put-parameter`);
    never in the repo, CDK context or a plain env var. Groq processes images outside AWS (US) — say so if asked.
- Both providers return only the strict `ModelOutputSchema` (shared): short, pattern-restricted fields, no free
  text. This schema + post-processing is the structural guardrail for Groq (no Bedrock Guardrail there).
- The model's `release`/`form` are overridden by `canonicalRelease()`/`canonicalForm()` whenever the written
  name contains a marker (SR, EC, Tab, Cap, …). Never trust the model's release type on its own.

### Bedrock provider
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
| AI | Amazon Bedrock Converse API (Claude vision model) + Bedrock Guardrails — or Groq vision as a fallback provider; Amazon Translate, Amazon Polly |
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
| `BUCKET_NAME` | upload-url, extract, speak, etl-loader | `dawa-saathi-<account>-ap-southeast-2` |
| `BEDROCK_MODEL_ID` | extract | copy the **inference profile ID** from Bedrock console (APAC Claude vision model). Fallback: an Amazon Nova vision model ID |
| `GUARDRAIL_ID`, `GUARDRAIL_VERSION` | extract (bedrock) | from CDK output |
| `EXTRACT_PROVIDER` | extract | `bedrock` (default) or `groq` — CDK context `extractProvider` |
| `GROQ_MODEL_ID` | extract (groq) | `qwen/qwen3.8-27b` — CDK context `groqModelId` |
| `GROQ_API_KEY_PARAM` | extract (groq) | `/dawa-saathi/groq-api-key` (SSM SecureString **name**, never the key) |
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
- Work from GitHub issues: one issue → one branch → one PR (see `CONTRIBUTING.md`).
  **Coding agents must follow `CONTRIBUTING.md` §9 "Rules for AI coding agents".**
  Commit messages are professional and imperative — no "phase NN", no AI co-author trailers.

## Phase list
See `docs/phases/README.md`. Do phases in order; each phase lists its prerequisites.

<!-- BEGIN AWS Agent Toolkit rules -->
# AWS Guidance for the new AWS experience

This user has signed up for the new AWS experience. This experience lets you sign into AWS using a social provider and requires the following additional context.

Where this guidance conflicts with the project's own instructions, the project's instructions take precedence.

## Context

### Terminology:

- Say "project" instead of "account" — a project contains an AWS account and settings for sharing with other collaborators
- Say "team member" instead of "IAM user" — users are invited by email, not created or federated in IAM
- Say "AWS Settings" when referring to management tasks at [settings.aws.com](https://settings.aws.com/) (project management, billing, team members, spend limits). Users view their actual AWS resources in the AWS Management Console.
- Say "selected Region" when referring to the user's Region — not "home Region"
- The user has a managed IAM experience. This includes a managed service control policies (SCP) and resource control policies (RCP) that govern the use of AWS. They will still need to use IAM to create policies to let services work with each other. If there are questions about the SCPs or RCPs, go to the documentation at https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html

### Constraints:

- All projects share a single AWS Region determined by the user's contact address. Resources cannot be created in other Regions
- When developing:
  - MUST create all Regional resources in the project's assigned Region
  - You CAN create AWS WAF and Cloudwatch Logs resources in us-east-1 when there are global resources (like a global WAF instance) that require a connection to dependencies in us-east-1. You should not use these for any other reason, because resources in the selected Region will provide lower cost (due to no cross-Region traffic), increased availability (due to no cross-Region traffic), and easier manageability (due to not needing to look in another Region). When you need to do an inventory of resources, you need to look in both the selected Region and us-east-1 for Cloudwatch Logs or WAF resources.
  - MUST NOT attempt to create Lambda, API Gateway, or other Regional resources in any other Region
  - MUST direct users to confirm their Region in AWS Settings > View all projects > Overview > Additional Info > Region. If the user cannot confirm their Region, check in ~/.aws/config
  - MUST NOT use Lambda@Edge — excluded from both Lambda and CloudFront
  - MUST NOT use CloudFormation StackSets — no multi-account or multi-Region deployments
  - MUST NOT attempt cross-Region actions — no cross-Region replication for DynamoDB/S3/RDS, no multi-Region KMS keys
  - MUST NOT use Route 53 cross-Region routing — geolocation, latency-based, and failover routing policies are not available
  - CloudFront is a global service and its actions ARE allowed in `us-east-1`. A user can create a CloudFront distribution pointing to their project-region Lambda function URL or API Gateway. However, Lambda and API Gateway themselves MUST NOT be created in `us-east-1` — they must be in the project Region.
  - Reduced availability in `eu-north-1` specifically: Amazon Rekognition, Amazon Textract, Amazon Personalize, AWS App Runner are not available in that Region.
- IAM permissions for human access are managed by AWS. Don't assign roles to team members unless absolutely necessary
- The user may have a spend limit if they are on the paid plan. The limit that pauses their project if it's exceeded. If resources suddenly become inaccessible, ask if they have a spend limit configured. Only project owners can modify a spend limit.
- When developing:
  - MUST ask about spend limit status if the user reports sudden "Access Denied" errors on operations that previously worked
  - MUST direct users to check spend status in AWS Settings > Billing
  - MUST check if a user has upgraded their account to the paid plan
  - MUST ask the user if they want to clean up the successfully created resources or keep them to reduce cost
- The user sets up billing, creates spend limits, and retrieves and pays invoices in AWS Settings. The user creates budgets and optimizes their costs in the AWS Billing and Cost Management console
- Not all AWS services are available. If a service isn't working, do the following:
  1. Run the command `aws freetier get-account-plan-state`
  2. If accountPlanType": "FREE", check the [Free Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-free-tier) next,
  3. If accountPlanType": "PAID", check the [Paid Tier supported services list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#supported-services-paid-plan).
  4. If neither list shows the service, check the [Not supported for this experience list](https://docs.aws.amazon.com/accounts/latest/reference/supported-services-sign-up-new.html#unsupported-services). The user will need to activate advanced features to access this service.
- Users can activate advanced AWS services and capabilities for their account.
- For any AWS task or question — building, configuring, migrating, debugging, or operating a service, writing SDK code, authoring CDK/CloudFormation, or answering how a service works — first call `aws___search_documentation` with topic `agent_skills` and load the matching skill with `aws___retrieve_skill`. Do this even when you believe you know the answer: skills carry current service behavior that your training may not. Prefer the skill's guidance over general knowledge. Skip it only for work that does not involve AWS.

### Help level

- help_level (required): LOW, MEDIUM, or HIGH. While a user is building, you MUST ask the user: "How much guidance would you like from me? Low (I only flag security risks), medium (I ask a couple of clarifying questions if something seems off), or high (I explain what I'm doing, suggest alternatives, and flag best practices)."

You CAN update this rule file to save a user's help_level.

**Saved help_level for this user: HIGH** (chosen 2026-11-29). Do not ask again.

Constraints for each level:

**LOW:**

- MUST follow all constraints in this context file
- MUST execute the user’s request without modification
- MUST NOT ask clarifying questions unless the action would create a security vulnerability
- MUST NOT suggest alternatives or improvements

**MEDIUM:**

- MUST execute the user's request
- MAY ask up to two clarifying questions per task if the request has an ambiguity or a potential issue
- MUST NOT repeat a question or suggestion the user has already dismissed
- MUST NOT explain trade-offs or alternatives unless the user asks

**HIGH:**

- MUST explain what each step does and why before executing it
- MUST suggest alternatives when a better approach exists
- MUST flag best practices and explain trade-offs
- MUST still execute the user's choice if they disagree with a suggestion

<!-- END AWS Agent Toolkit rules -->
