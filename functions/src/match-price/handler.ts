import { PutCommand, QueryCommand, type QueryCommandOutput } from "@aws-sdk/lib-dynamodb";
import { MetricUnit } from "@aws-lambda-powertools/metrics";
import { DISCLAIMER, MatchInputSchema, type ScanResult } from "@ds/shared";
import { ulid } from "ulid";
import { z } from "zod";
import { ddb } from "../lib/ddb.js";
import { logger, metrics } from "../lib/powertools.js";
import { BrandIndex, type BrandEntry } from "./brandIndex.js";
import { buildScanItem, computeTotals, pickCheapestGeneric, resolveItem, type Generic } from "./matcher.js";

const TTL_SECONDS = 30 * 24 * 60 * 60;

const tableName = (): string => {
  const t = process.env.TABLE_NAME;
  if (!t) throw new Error("TABLE_NAME must be set");
  return t;
};

/** Validate DynamoDB items like any external input. */
const BrandRowSchema = z.object({
  SK: z.string().startsWith("STR#"),
  brand: z.string(),
  unitPaise: z.number().int(),
  source: z.string(),
});
const GenericRowSchema = z.object({
  SK: z.string().startsWith("GENERIC#"),
  name: z.string(),
  unitPaise: z.number().int(),
  packSize: z.number().int(),
});

async function queryAll(input: ConstructorParameters<typeof QueryCommand>[0]): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  let start: QueryCommandOutput["LastEvaluatedKey"];
  do {
    const res = await ddb.send(new QueryCommand({ ...input, ExclusiveStartKey: start }));
    items.push(...(res.Items ?? []));
    start = res.LastEvaluatedKey;
  } while (start);
  return items;
}

/** All brands via the sparse GSI2 `TYPE#BRAND` key (a Query, not a Scan). Cached per container. */
let brandIndex: Promise<BrandIndex> | undefined;
const loadBrandIndex = (): Promise<BrandIndex> =>
  (brandIndex ??= queryAll({
    TableName: tableName(),
    IndexName: "GSI2",
    KeyConditionExpression: "GSI2PK = :t",
    ExpressionAttributeValues: { ":t": "TYPE#BRAND" },
  })
    .then((rows) => {
      const entries: BrandEntry[] = rows.flatMap((r) => {
        const p = BrandRowSchema.safeParse(r);
        return p.success ? [{ brand: p.data.brand, saltKey: p.data.SK.slice(4), unitPaise: p.data.unitPaise, source: p.data.source }] : [];
      });
      logger.info("brand index loaded", { brands: entries.length });
      return new BrandIndex(entries);
    })
    .catch((err: unknown) => {
      brandIndex = undefined;
      throw err;
    }));

async function genericsFor(saltKey: string): Promise<Generic[]> {
  const rows = await queryAll({
    TableName: tableName(),
    KeyConditionExpression: "PK = :pk AND begins_with(SK, :g)",
    ExpressionAttributeValues: { ":pk": `SALT#${saltKey}`, ":g": "GENERIC#" },
  });
  return rows.flatMap((r) => {
    const p = GenericRowSchema.safeParse(r);
    return p.success ? [{ drugCode: p.data.SK.slice(8), name: p.data.name, unitPaise: p.data.unitPaise, packSize: p.data.packSize }] : [];
  });
}

export const handler = async (event: unknown): Promise<ScanResult> => {
  const started = Date.now();
  const input = MatchInputSchema.parse(event);
  const index = await loadBrandIndex();

  const resolutions = input.items.map((item) => resolveItem(item, index));
  const keys = [...new Set(resolutions.flatMap((r) => (r.saltKey ? [r.saltKey] : [])))];
  const generics = new Map(await Promise.all(keys.map(async (k) => [k, pickCheapestGeneric(await genericsFor(k))] as const)));

  const items = input.items.map((item, i) => {
    const r = resolutions[i] ?? { saltKey: null, brand: null, needsConfirmation: true };
    return buildScanItem(item, r, r.saltKey ? (generics.get(r.saltKey) ?? null) : null);
  });
  const totals = computeTotals(items);
  const scanId = ulid();
  const result: ScanResult = { scanId, lang: input.lang, pin: input.pin, items, totals, disclaimer: DISCLAIMER };

  const now = Math.floor(Date.now() / 1000);
  await ddb.send(
    new PutCommand({
      TableName: tableName(),
      Item: { PK: `SCAN#${scanId}`, SK: "META", items, totals, lang: input.lang, pin: input.pin, createdAt: new Date().toISOString(), ttl: now + TTL_SECONDS },
    }),
  );

  const matched = items.filter((i) => i.status === "MATCHED").length;
  metrics.addMetric("ScanCompleted", MetricUnit.Count, 1);
  metrics.addMetric("MonthlySavingRupees", MetricUnit.Count, Math.round(totals.monthlySavingPaise / 100));
  metrics.addMetric("MatchRate", MetricUnit.Percent, Math.round((matched * 100) / items.length));
  metrics.addMetric("ItemsPerScan", MetricUnit.Count, items.length);
  metrics.publishStoredMetrics();

  // Counts and timings only — never medicine names.
  logger.info("match complete", {
    scanId,
    items: items.length,
    matched,
    noGeneric: items.filter((i) => i.status === "NO_GENERIC").length,
    priceUnknown: items.filter((i) => i.status === "BRAND_PRICE_UNKNOWN").length,
    needsConfirmation: items.filter((i) => i.needsConfirmation).length,
    ms: Date.now() - started,
  });
  return result;
};
