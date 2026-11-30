import { QueryCommand, type QueryCommandInput, type QueryCommandOutput } from "@aws-sdk/lib-dynamodb";
import { KendrasQuerySchema, type Kendra } from "@ds/shared";
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { z } from "zod";
import { ddb } from "../lib/ddb.js";
import { badRequest, ok, serverError, withCors } from "../lib/http.js";
import { logger } from "../lib/powertools.js";
import { mapsUrl, rankKendras } from "./nearby.js";

const KendraRowSchema = z.object({
  SK: z.string().startsWith("KENDRA#"),
  PK: z.string().startsWith("PIN#"),
  name: z.string(),
  address: z.string(),
  district: z.string().default(""),
  state: z.string().default(""),
  phone: z.string().default(""),
});

const toKendras = (rows: Record<string, unknown>[]): Kendra[] =>
  rows.flatMap((r) => {
    const p = KendraRowSchema.safeParse(r);
    if (!p.success) return [];
    const pin = p.data.PK.slice(4);
    return [{ id: p.data.SK.slice(7), name: p.data.name, address: p.data.address, pin, district: p.data.district, state: p.data.state, phone: p.data.phone, mapsUrl: mapsUrl(p.data.address, pin) }];
  });

async function queryAll(input: Omit<QueryCommandInput, "TableName">): Promise<Record<string, unknown>[]> {
  const items: Record<string, unknown>[] = [];
  let start: QueryCommandOutput["LastEvaluatedKey"];
  do {
    const res = await ddb.send(new QueryCommand({ TableName: process.env.TABLE_NAME, ...input, ExclusiveStartKey: start }));
    items.push(...(res.Items ?? []));
    start = res.LastEvaluatedKey;
  } while (start);
  return items;
}

export const handler = withCors(async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const started = Date.now();
  const q = KendrasQuerySchema.safeParse(event.queryStringParameters ?? {});
  if (!q.success) return badRequest("BAD_REQUEST", q.error.issues[0]?.message ?? "Invalid query");
  const { pin, limit } = q.data;

  try {
    const exact = toKendras(await queryAll({ KeyConditionExpression: "PK = :pk", ExpressionAttributeValues: { ":pk": `PIN#${pin}` } }));
    const nearby =
      exact.length >= limit
        ? []
        : toKendras(
            await queryAll({ IndexName: "GSI2", KeyConditionExpression: "GSI2PK = :p", ExpressionAttributeValues: { ":p": `PIN3#${pin.slice(0, 3)}` } }),
          );
    const res = rankKendras(exact, nearby, pin, limit);
    logger.info("kendras", { matchType: res.matchType, returned: res.kendras.length, ms: Date.now() - started });
    return ok(res);
  } catch (err) {
    logger.error("kendras failed", { error: err instanceof Error ? err.name : "unknown" });
    return serverError();
  }
});
