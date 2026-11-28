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
