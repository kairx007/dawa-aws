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
