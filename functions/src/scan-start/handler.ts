import { SFNClient, StartSyncExecutionCommand, type StartSyncExecutionCommandOutput } from "@aws-sdk/client-sfn";
import { ScanRequestSchema, ScanResultSchema } from "@ds/shared";
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { badRequest, errorResponse, ok, serverError, withCors } from "../lib/http.js";
import { logger } from "../lib/powertools.js";

const sfn = new SFNClient({});

/** Parse + validate the POST /scans body. Returns the state machine input or an error message. */
export function parseRequest(body: string | null): { ok: true; input: unknown } | { ok: false; message: string } {
  let json: unknown;
  try {
    json = JSON.parse(body ?? "");
  } catch {
    return { ok: false, message: "Body must be JSON" };
  }
  const parsed = ScanRequestSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, message: first ? `${first.path.join(".") || "body"}: ${first.message}` : "Invalid request" };
  }
  return { ok: true, input: parsed.data };
}

/** Map a StartSyncExecution result to the API response (docs/API_CONTRACT.md). */
export function toResponse(res: Pick<StartSyncExecutionCommandOutput, "status" | "output" | "error">): APIGatewayProxyResult {
  if (res.status === "SUCCEEDED") {
    const parsed = ScanResultSchema.safeParse(JSON.parse(res.output ?? "null"));
    return parsed.success ? ok(parsed.data) : serverError();
  }
  if (res.error === "UNREADABLE_IMAGE")
    return errorResponse(422, "UNREADABLE_IMAGE", "We could not read any medicines in this photo. Please retake it in good light.");
  return serverError();
}

export const handler = withCors(async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const started = Date.now();
  const req = parseRequest(event.body);
  if (!req.ok) return badRequest("BAD_REQUEST", req.message);

  try {
    const res = await sfn.send(
      new StartSyncExecutionCommand({ stateMachineArn: process.env.STATE_MACHINE_ARN, input: JSON.stringify(req.input) }),
    );
    logger.info("scan finished", { status: res.status, error: res.error, ms: Date.now() - started });
    return toResponse(res);
  } catch (err) {
    if (err instanceof Error && /Throttl/i.test(err.name)) return errorResponse(429, "THROTTLED", "Too many requests, please retry");
    logger.error("scan failed", { error: err instanceof Error ? err.name : "unknown" });
    return serverError();
  }
});
