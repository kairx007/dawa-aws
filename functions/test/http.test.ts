import { afterEach, describe, expect, it } from "bun:test";
import { badRequest, ok, serverError } from "../src/lib/http.js";
import { handler } from "../src/health/handler.js";

const ORIGIN = "http://localhost:3000";

describe("http helpers", () => {
  afterEach(() => {
    delete process.env.ALLOWED_ORIGIN;
  });

  it("ok() returns JSON body with CORS headers", () => {
    process.env.ALLOWED_ORIGIN = ORIGIN;
    const res = ok({ a: 1 }, 201);
    expect(res.statusCode).toBe(201);
    expect(res.headers?.["Access-Control-Allow-Origin"]).toBe(ORIGIN);
    expect(res.headers?.["Content-Type"]).toBe("application/json");
    expect(JSON.parse(res.body)).toEqual({ a: 1 });
  });

  it("badRequest() uses the API error shape", () => {
    const res = badRequest("BAD_REQUEST", "pin must be 6 digits");
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body)).toEqual({ error: { code: "BAD_REQUEST", message: "pin must be 6 digits" } });
  });

  it("serverError() returns INTERNAL with a default message", () => {
    const res = serverError();
    expect(res.statusCode).toBe(500);
    expect(JSON.parse(res.body)).toEqual({ error: { code: "INTERNAL", message: "Something went wrong" } });
  });
});

describe("health handler", () => {
  it("returns ok with an ISO time", async () => {
    const res = await handler();
    const body = JSON.parse(res.body) as { ok: boolean; time: string };
    expect(res.statusCode).toBe(200);
    expect(body.ok).toBe(true);
    expect(Number.isNaN(Date.parse(body.time))).toBe(false);
  });
});
