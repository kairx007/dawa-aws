import type { APIGatewayProxyResult } from "aws-lambda";

export type ErrorCode = "BAD_REQUEST" | "NOT_FOUND" | "THROTTLED" | "UNREADABLE_IMAGE" | "INTERNAL";

export const cors = (): Record<string, string> => ({
  "Access-Control-Allow-Origin": process.env.ALLOWED_ORIGIN ?? "*",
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
