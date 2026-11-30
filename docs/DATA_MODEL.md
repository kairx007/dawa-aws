# Dawa Saathi — Data model

## DynamoDB: single table `DawaSaathiTable` (on-demand)
Keys: `PK` (string), `SK` (string). TTL attribute: `ttl` (epoch seconds).
GSI1: `GSI1PK` / `GSI1SK` — find items by saltKey.
GSI2: `GSI2PK` / `GSI2SK` — find Kendras by PIN prefix.

| Entity | PK | SK | GSI1PK / GSI1SK | GSI2PK / GSI2SK | Attributes |
|---|---|---|---|---|---|
| Generic (PMBJP) | `SALT#<saltKey>` | `GENERIC#<drugCode>` | — | — | name, unitSize, packSize, mrpPaise, unitPaise, group |
| Brand | `BRAND#<brandNorm>` | `STR#<saltKey>` | `SALT#<saltKey>` / `BRAND#<brandNorm>` | `TYPE#BRAND` / `BRAND#<brandNorm>#<saltKey>` (sparse type index) | brand, maker, packSize, mrpPaise, unitPaise, source, verifiedOn |
| Kendra | `PIN#<pin>` | `KENDRA#<id>` | — | `PIN3#<first3digits>` / `PIN#<pin>#<id>` | name, address, district, state, phone |
| Scan | `SCAN#<ulid>` | `META` | — | — | items, totals, lang, pin, createdAt, `ttl` (now + 30 d) |

Access patterns
1. Generics for a saltKey → Query `PK = SALT#<saltKey>`, `begins_with(SK, "GENERIC#")`, pick lowest `unitPaise`.
2. Brand by name → GetItem/Query `PK = BRAND#<brandNorm>`; if missing, fuzzy match against the in-memory brand list.
   The in-memory list is loaded once per cold start with Query GSI2 `GSI2PK = TYPE#BRAND` (no Scan).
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
