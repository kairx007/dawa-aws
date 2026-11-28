# Dawa Saathi — Architecture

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
