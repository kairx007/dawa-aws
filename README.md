# Dawa Saathi

Photograph a prescription → see the exact Jan Aushadhi (PMBJP) generic for each medicine, the monthly
and yearly saving, a spoken Hindi summary, and the nearest Jan Aushadhi Kendras.

> Confirm with your pharmacist or doctor before switching medicines.

**Live:** https://dawasaathi.kairx.dev · **Demo with sample data:** https://dawasaathi.kairx.dev/?demo=1

**Submission documents:** [Combined PDF](docs/submission/dawa-saathi-submission.pdf) · [Idea Brief](docs/submission/idea-brief.pdf) · [Build Summary](docs/submission/build-summary.pdf)
(LaTeX sources in `docs/submission/`, build with `tectonic -X compile <file>.tex`) ·
[Demo video script](docs/submission/demo-video-script.md)

The full README (setup, demo, architecture diagram) is tracked in issue #47. Project rules for
contributors and coding agents: [`CLAUDE.md`](CLAUDE.md), [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Architecture decisions

### `POST /v1/scans` → `scan-start` Lambda → Step Functions Express (sync)
The phase spec allows either API Gateway's direct `StepFunctionsIntegration.startExecution` or a thin
Lambda. We use the **thin `scan-start` Lambda** (`functions/src/scan-start/handler.ts`) because the direct
integration:
- does not add `Access-Control-Allow-Origin` to real (non-OPTIONS) responses without custom mapping templates,
- cannot easily map the state machine's `UNREADABLE_IMAGE` failure to HTTP 422 with our
  `{ "error": { "code", "message" } }` shape,
- skips the zod request validation every external input must have.

The Lambda validates the body, calls `StartSyncExecution` (IAM scoped to the one state machine), maps
`UNREADABLE_IMAGE` → 422 and throttling → 429, and returns the `ScanResult` with CORS headers.

Pipeline (`infra/lib/workflow.ts`): `HasItems?` → (confirmed items) or extract → match-price → speak.
Timeouts: state machine 27 s, scan-start 28 s (API Gateway's limit is 29 s). Logging is level ALL
**without execution data**, because payloads contain medicine lists.

### Request validation lives in the Lambdas (zod), not API Gateway validators
API Gateway request validators answer with their own `{"message": ...}` body and no CORS headers, so a
browser cannot read the error. Every HTTP Lambda validates with the shared zod schemas and returns our
`{ "error": { "code", "message" } }` shape with CORS.

### Browser uploads: presigned PUT without checksums
`POST /v1/uploads` signs a 5-minute PUT for `rx-images/<uuid>.<ext>`. The signing S3 client uses
`requestChecksumCalculation: "WHEN_REQUIRED"`; otherwise SDK v3 adds a CRC32 checksum that a plain
browser `PUT` does not send, and S3 rejects it.

### Extraction provider: Bedrock (default) or Groq
See `CLAUDE.md` → "Extraction providers". The AWS Free plan currently blocks Bedrock, Textract and
Translate, so the stack is deployed with `-c extractProvider=groq`.

### No Amazon Translate
Summary sentences are hand-written templates for all six languages (`functions/src/speak/templates.ts`),
with rupee amounts formatted in code and never translated. Polly speaks Hindi (Kajal neural, Aditi
standard fallback) or English; other languages get Hindi audio plus on-screen text in their language.
