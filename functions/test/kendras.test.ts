import { describe, expect, it } from "bun:test";
import { ExtractInputSchema, KendrasQuerySchema, UploadResponseSchema, type Kendra } from "@ds/shared";
import { mapsUrl, rankKendras } from "../src/kendras/nearby.js";
import { S3Client } from "@aws-sdk/client-s3";
import { newKey, parseUploadRequest, presignUpload } from "../src/upload-url/handler.js";

const k = (id: string, pin: string): Kendra => ({
  id,
  name: `Jan Aushadhi Kendra ${id}`,
  address: `Shop 1, Test Road`,
  pin,
  district: "Test",
  state: "Maharashtra",
  phone: "",
  mapsUrl: mapsUrl("Shop 1, Test Road", pin),
});

describe("rankKendras", () => {
  it("exact PIN results come first with EXACT_PIN", () => {
    const r = rankKendras([k("B", "400076"), k("A", "400076")], [k("C", "400077")], "400076", 5);
    expect(r.matchType).toBe("EXACT_PIN");
    expect(r.kendras.map((x) => x.id)).toEqual(["A", "B", "C"]);
  });
  it("fills with nearby Kendras sorted by PIN distance", () => {
    const nearby = [k("far", "400099"), k("near", "400075"), k("mid", "400080")];
    const r = rankKendras([], nearby, "400076", 5);
    expect(r.matchType).toBe("NEARBY_PIN");
    expect(r.kendras.map((x) => x.id)).toEqual(["near", "mid", "far"]);
  });
  it("respects limit", () => {
    const nearby = Array.from({ length: 20 }, (_, i) => k(`K${String(i).padStart(2, "0")}`, String(400000 + i)));
    expect(rankKendras([], nearby, "400010", 3).kendras.map((x) => x.pin)).toEqual(["400010", "400009", "400011"]);
  });
  it("dedupes Kendras present in both lists", () => {
    const r = rankKendras([k("A", "400076")], [k("A", "400076"), k("B", "400076")], "400076", 5);
    expect(r.kendras.map((x) => x.id)).toEqual(["A", "B"]);
  });
  it("empty → NONE", () => {
    expect(rankKendras([], [], "110001", 5)).toEqual({ pin: "110001", matchType: "NONE", kendras: [] });
  });
  it("exact results beyond limit are cut", () => {
    const exact = Array.from({ length: 8 }, (_, i) => k(`E${i}`, "400076"));
    expect(rankKendras(exact, [], "400076", 5).kendras).toHaveLength(5);
  });
});

describe("mapsUrl", () => {
  it("is a key-free Google Maps search with an encoded query", () => {
    const u = new URL(mapsUrl("Shop 4, Powai & Co", "400076"));
    expect(u.origin + u.pathname).toBe("https://www.google.com/maps/search/");
    expect(u.searchParams.get("api")).toBe("1");
    expect(u.searchParams.get("query")).toBe("Jan Aushadhi Kendra Shop 4, Powai & Co 400076");
  });
});

describe("KendrasQuerySchema", () => {
  it("defaults limit to 5 and coerces strings", () => {
    expect(KendrasQuerySchema.parse({ pin: "400076" })).toEqual({ pin: "400076", limit: 5 });
    expect(KendrasQuerySchema.parse({ pin: "400076", limit: "3" }).limit).toBe(3);
  });
  it.each([{ pin: "40007" }, { pin: "040076" }, { pin: "abcdef" }, {}, { pin: "400076", limit: "0" }, { pin: "400076", limit: "11" }])(
    "rejects %j",
    (q) => expect(KendrasQuerySchema.safeParse(q).success).toBe(false),
  );
});

describe("upload-url", () => {
  it("accepts only the three image types", () => {
    expect(parseUploadRequest(JSON.stringify({ contentType: "image/png" }))).toEqual({ contentType: "image/png" });
    for (const body of [JSON.stringify({ contentType: "application/pdf" }), JSON.stringify({ contentType: "image/png", x: 1 }), "{", null])
      expect(parseUploadRequest(body)).toBeNull();
  });
  it("keys are uuid under rx-images/ and accepted by the extract input schema", () => {
    const key = newKey("image/jpeg");
    expect(key).toMatch(/^rx-images\/[0-9a-f-]{36}\.jpg$/);
    expect(newKey("image/webp")).toEndWith(".webp");
    expect(ExtractInputSchema.safeParse({ key, lang: "hi" }).success).toBe(true);
    expect(UploadResponseSchema.safeParse({ uploadUrl: "https://example.com/x", key, expiresIn: 300 }).success).toBe(true);
  });
});

describe("presignUpload", () => {
  // Offline: dummy credentials, no AWS call.
  const client = new S3Client({ region: "ap-southeast-2", credentials: { accessKeyId: "AKIDTEST", secretAccessKey: "test" }, requestChecksumCalculation: "WHEN_REQUIRED" });
  it("signs content-type (S3 rejects a mismatched type) and adds no checksum", async () => {
    const url = new URL(await presignUpload(client, "bucket", "rx-images/x.png", "image/png"));
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-type;host");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
    expect([...url.searchParams.keys()].some((k) => k.toLowerCase().includes("checksum"))).toBe(false);
  });
});
