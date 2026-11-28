# Phase 01 — Infra foundation (CDK)  (2 h)

## Goal
One CDK stack `DawaSaathiStack` in ap-southeast-2 that creates the bucket, table, REST API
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
bunx cdk bootstrap aws://<ACCOUNT_ID>/ap-southeast-2
bunx cdk deploy -c alertEmail=you@example.com -c allowedOrigins='["http://localhost:3000"]'
curl "$API_URL/health"
```

## Prompt for your AI coding agent
```
Read CLAUDE.md and docs/DATA_MODEL.md. Implement Phase 01 exactly as specified in
docs/phases/PHASE_01_INFRA_FOUNDATION.md: CDK stack DawaSaathiStack (ap-southeast-2) with the S3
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
- Forgetting `cdk bootstrap` in ap-southeast-2 → deploy fails with "SSM parameter /cdk-bootstrap not found".
- `autoDeleteObjects` adds a custom-resource Lambda — that's fine.
