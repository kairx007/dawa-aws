# Raw data sources

Official sources only. Downloaded files keep the export date in their name.

| File | Description | Source URL | Downloaded on | Rows | Committed |
|---|---|---|---|---|---|
| `pmbjp_products_2026-11-30.csv` | PMBJP product list with MRP (CSV export) | _to fill: janaushadhi.gov.in product list page_ | 2026-11-30 | 2,453 | yes |
| `kendras_2026-11-30.csv` | Jan Aushadhi Kendra list, all India (CSV export) | _to fill: janaushadhi.gov.in Kendra locator page_ | 2026-11-30 | 21,912 | **no** — gitignored |

The Kendra export's `Name` column holds store owners' personal names, so the raw file is not committed and
`data/scripts/clean_kendras.ts` drops that column (the clean file is committed). Re-download it to re-run the cleaner.

Clean outputs: `bun data/scripts/clean_pmbjp.ts && bun data/scripts/clean_kendras.ts` → `data/clean/`.
