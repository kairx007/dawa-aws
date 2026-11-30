import {
  KendrasResponseSchema,
  ScanResultSchema,
  UploadResponseSchema,
  type KendrasResponse,
  type MatchItem,
  type ScanResult,
  type UploadResponse,
} from "@ds/shared";
import type { z } from "zod";
import { mockApi } from "./mock";

export type Lang = ScanResult["lang"];
import { ApiError, type ApiErrorCode } from "./errors";

export { ApiError, type ApiErrorCode };

const BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");
/** `?demo=1` forces sample data at runtime (lets judges see the full flow on the live site). */
const DEMO_PARAM = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("demo");
export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === "1" || !BASE || DEMO_PARAM;

const KNOWN_CODES = new Set<ApiErrorCode>(["BAD_REQUEST", "NOT_FOUND", "THROTTLED", "UNREADABLE_IMAGE", "INTERNAL"]);

async function request<S extends z.ZodTypeAny>(path: string, schema: S, init: RequestInit = {}, timeoutMs = 30_000): Promise<z.infer<S>> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) throw new ApiError("OFFLINE");
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...init.headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new ApiError(err instanceof DOMException && err.name === "TimeoutError" ? "TIMEOUT" : "NETWORK");
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 429) throw new ApiError("THROTTLED");
    const code = (body as { error?: { code?: string } } | null)?.error?.code as ApiErrorCode | undefined;
    throw new ApiError(code && KNOWN_CODES.has(code) ? code : "INTERNAL");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new ApiError("INTERNAL", "Unexpected response");
  return parsed.data;
}

export type ImageType = "image/jpeg" | "image/png" | "image/webp";

export const createUpload = (contentType: ImageType): Promise<UploadResponse> =>
  USE_MOCK ? mockApi.createUpload(contentType) : request("/uploads", UploadResponseSchema, { method: "POST", body: JSON.stringify({ contentType }) });

export async function putImage(url: string, blob: Blob, contentType: ImageType): Promise<void> {
  if (USE_MOCK) return mockApi.putImage();
  let res: Response;
  try {
    res = await fetch(url, { method: "PUT", headers: { "Content-Type": contentType }, body: blob, signal: AbortSignal.timeout(30_000) });
  } catch {
    throw new ApiError("NETWORK");
  }
  if (!res.ok) throw new ApiError("INTERNAL", `Upload failed (${res.status})`);
}

export type ScanRequest = { key: string; lang: Lang; pin?: string } | { items: MatchItem[]; lang: Lang; pin?: string };

export const createScan = (req: ScanRequest, mockHint = ""): Promise<ScanResult> =>
  USE_MOCK ? mockApi.createScan(req, mockHint) : request("/scans", ScanResultSchema, { method: "POST", body: JSON.stringify(req) }, 30_000);

export const getKendras = (pin: string, limit = 5): Promise<KendrasResponse> =>
  USE_MOCK ? mockApi.getKendras(pin) : request(`/kendras?pin=${encodeURIComponent(pin)}&limit=${limit}`, KendrasResponseSchema);
