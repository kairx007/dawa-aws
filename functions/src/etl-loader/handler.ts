import type { Readable } from "node:stream";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { BatchWriteCommand } from "@aws-sdk/lib-dynamodb";
import { MetricUnit } from "@aws-lambda-powertools/metrics";
import { ETL_FILES, EtlEventSchema, type EtlFile } from "@ds/shared";
import { parse } from "csv-parse";
import { ddb } from "../lib/ddb.js";
import { logger, metrics } from "../lib/powertools.js";
import { s3 } from "../lib/s3.js";
import { BatchWriter, type SendBatch } from "./batch.js";
import { PARSERS, type Item } from "./parsers.js";

export interface EtlCounts {
  generics: number;
  brands: number;
  kendras: number;
  invalid: number;
}

const MAX_LOGGED_INVALID = 20;

/** Validates and writes rows from one CSV stream. Pure apart from the injected writer. */
export async function loadRows(
  file: EtlFile,
  rows: AsyncIterable<unknown>,
  writer: BatchWriter,
  counts: EtlCounts,
  onInvalid: (line: number, issues: string[]) => void,
): Promise<void> {
  const { count, parse: toItem } = PARSERS[file];
  let line = 1; // header
  for await (const row of rows) {
    line++;
    const r = toItem(row);
    if (r.ok) {
      await writer.add(r.item);
      counts[count]++;
    } else {
      counts.invalid++;
      onInvalid(line, r.issues);
    }
  }
}

const sendBatch =
  (tableName: string): SendBatch =>
  async (items: Item[]) => {
    const res = await ddb.send(
      new BatchWriteCommand({ RequestItems: { [tableName]: items.map((Item) => ({ PutRequest: { Item } })) } }),
    );
    return (res.UnprocessedItems?.[tableName] ?? []).flatMap((w) => (w.PutRequest?.Item ? [w.PutRequest.Item as Item] : []));
  };

export const handler = async (event: unknown): Promise<EtlCounts> => {
  const tableName = process.env.TABLE_NAME;
  const bucket = process.env.BUCKET_NAME;
  if (!tableName || !bucket) throw new Error("TABLE_NAME and BUCKET_NAME must be set");

  const input = EtlEventSchema.parse(event ?? {});
  const files = input.files ?? [...ETL_FILES];
  const counts: EtlCounts = { generics: 0, brands: 0, kendras: 0, invalid: 0 };
  const writer = new BatchWriter(sendBatch(tableName));
  let logged = 0;

  try {
    for (const file of files) {
      const started = Date.now();
      const obj = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: `raw-data/${file}` }));
      if (!obj.Body) throw new Error(`Empty object: raw-data/${file}`);
      const rows = (obj.Body as Readable).pipe(parse({ columns: true, bom: true, skip_empty_lines: true, trim: true }));
      await loadRows(file, rows, writer, counts, (line, issues) => {
        if (logged++ < MAX_LOGGED_INVALID) logger.warn("invalid row skipped", { file, line, issues });
      });
      await writer.flush();
      logger.info("file loaded", { file, ms: Date.now() - started });
    }

    metrics.addMetric("EtlRowsLoaded", MetricUnit.Count, writer.written);
    logger.info("etl complete", { ...counts, written: writer.written });
    return counts;
  } finally {
    metrics.publishStoredMetrics();
  }
};
