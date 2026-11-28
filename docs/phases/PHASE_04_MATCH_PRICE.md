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
