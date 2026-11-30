import type { APIGatewayProxyResult } from "aws-lambda";
import { ok, serverError } from "../lib/http.js";
import { logger } from "../lib/powertools.js";

export const handler = async (): Promise<APIGatewayProxyResult> => {
  try {
    return ok({ ok: true, time: new Date().toISOString() });
  } catch (err) {
    logger.error("health check failed", { error: err as Error });
    return serverError();
  }
};
