# Dawa Saathi — API contract (stage `v1`)

Base URL: `https://<api-id>.execute-api.ap-southeast-2.amazonaws.com/v1`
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
