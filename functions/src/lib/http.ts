import type { APIGatewayProxyResult } from "aws-lambda";

export type ErrorCode = "BAD_REQUEST" | "NOT_FOUND" | "THROTTLED" | "UNREADABLE_IMAGE" | "INTERNAL";

/** ALLOWED_ORIGIN is a comma-separated list (localhost + Amplify URL). */
const allowedOrigins = (): string[] =>
  (process.env.ALLOWED_ORIGIN ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

/** Echo the caller's origin when it is allowed; otherwise the first allowed origin. */
export function corsOrigin(requestOrigin?: string | null): string {
  const list = allowedOrigins();
  if (requestOrigin && list.includes(requestOrigin)) return requestOrigin;
  return list[0] ?? "*";
}

export const cors = (): Record<string, string> => ({
  "Access-Control-Allow-Origin": corsOrigin(),
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json",
});

export const ok = (body: unknown, status = 200): APIGatewayProxyResult => ({
  statusCode: status,
  headers: cors(),
  body: JSON.stringify(body),
});

export const errorResponse = (status: number, code: ErrorCode, message: string): APIGatewayProxyResult => ({
  statusCode: status,
  headers: cors(),
  body: JSON.stringify({ error: { code, message } }),
});

export const badRequest = (code: ErrorCode, message: string): APIGatewayProxyResult =>
  errorResponse(400, code, message);

export const serverError = (message = "Something went wrong"): APIGatewayProxyResult =>
  errorResponse(500, "INTERNAL", message);

type HeaderEvent = { headers?: Record<string, string | undefined> | null } | undefined;

/** Wrap an HTTP handler so every response carries the right per-request CORS origin. */
export const withCors =
  <E extends HeaderEvent>(fn: (event: E) => Promise<APIGatewayProxyResult>) =>
  async (event?: E): Promise<APIGatewayProxyResult> => {
    const res = await fn(event as E);
    const h = event?.headers ?? {};
    return { ...res, headers: { ...res.headers, "Access-Control-Allow-Origin": corsOrigin(h.origin ?? h.Origin), Vary: "Origin" } };
  };
