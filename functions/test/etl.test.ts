import { describe, expect, it } from "bun:test";
import { BATCH_SIZE, BatchWriter } from "../src/etl-loader/batch.js";
import { brandItem, genericItem, kendraItem, packSizeFromUnitSize, type Item } from "../src/etl-loader/parsers.js";
import { loadRows, type EtlCounts } from "../src/etl-loader/handler.js";

const generic = {
  drug_code: "123",
  generic_name: "Metformin Hydrochloride Prolonged Release Tablets IP 500 mg",
  unit_size: "10's",
  mrp_rupees: "10.00",
  group: "Anti-diabetic",
  salts: "metformin:500",
  form: "tab",
  release: "mr",
};
const brand = {
  brand: "Glycomet SR 500",
  maker: "USV",
  salts: "metformin:500",
  form: "tab",
  release: "mr",
  pack_size: "10",
  mrp_rupees: "47.00",
  source: "pack label",
  verified_on: "2026-11-29",
};
const kendra = {
  kendra_id: "PMBJK00123",
  name: "Jan Aushadhi Kendra - Powai",
  address: "Shop 4, Mumbai",
  district: "Mumbai Suburban",
  state: "Maharashtra",
  pin: "400076",
  phone: "",
};

describe("packSizeFromUnitSize", () => {
  it("reads counts and treats volumes as one unit", () => {
    expect(packSizeFromUnitSize("10's")).toBe(10);
    expect(packSizeFromUnitSize("15 tablets")).toBe(15);
    expect(packSizeFromUnitSize("10")).toBe(10);
    expect(packSizeFromUnitSize("100 ml")).toBe(1);
    expect(packSizeFromUnitSize("1 vial")).toBe(1);
  });
  it("reads counts followed by packaging words (real PMBJP unit sizes)", () => {
    expect(packSizeFromUnitSize("100's Bottle")).toBe(100);
    expect(packSizeFromUnitSize("30's in bottle")).toBe(30);
    expect(packSizeFromUnitSize("10's in mono-carton")).toBe(10);
    expect(packSizeFromUnitSize("30's bottle in monopack")).toBe(30);
    expect(packSizeFromUnitSize("30 s in container")).toBe(30);
    expect(packSizeFromUnitSize("200 MD")).toBe(1);
    expect(packSizeFromUnitSize("100 ml bottle")).toBe(1);
    expect(packSizeFromUnitSize("Vial & WFI")).toBe(1);
  });
});

describe("genericItem", () => {
  it("builds the DATA_MODEL generic item", () => {
    const r = genericItem(generic);
    expect(r).toEqual({
      ok: true,
      item: {
        PK: "SALT#metformin:500#tab#mr",
        SK: "GENERIC#123",
        name: generic.generic_name,
        unitSize: "10's",
        packSize: 10,
        mrpPaise: 1000,
        unitPaise: 100,
        group: "Anti-diabetic",
      },
    });
  });
  it("rejects rows without salts or with a bad price", () => {
    expect(genericItem({ ...generic, salts: "" }).ok).toBe(false);
    expect(genericItem({ ...generic, mrp_rupees: "ten" }).ok).toBe(false);
    expect(genericItem({ ...generic, salts: "metformin" }).ok).toBe(false);
  });
});

describe("brandItem", () => {
  it("builds brand item with GSI1 keys and paise", () => {
    const r = brandItem(brand);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.item).toMatchObject({
      PK: "BRAND#glycomet sr 500",
      SK: "STR#metformin:500#tab#mr",
      GSI1PK: "SALT#metformin:500#tab#mr",
      GSI1SK: "BRAND#glycomet sr 500",
      GSI2PK: "TYPE#BRAND",
      GSI2SK: "BRAND#glycomet sr 500#metformin:500#tab#mr",
      mrpPaise: 4700,
      unitPaise: 470,
      source: "pack label",
      verifiedOn: "2026-11-29",
    });
  });
  it("brand and generic with the same salts share a saltKey", () => {
    const g = genericItem(generic);
    const b = brandItem(brand);
    if (!g.ok || !b.ok) throw new Error("expected both to parse");
    expect(b.item.GSI1PK).toBe(g.item.PK);
  });
  it("rejects bad pack size and missing source", () => {
    expect(brandItem({ ...brand, pack_size: "0" }).ok).toBe(false);
    expect(brandItem({ ...brand, source: "" }).ok).toBe(false);
  });
});

describe("kendraItem", () => {
  it("builds PIN keys and GSI2 prefix keys", () => {
    const r = kendraItem(kendra);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.item).toMatchObject({
      PK: "PIN#400076",
      SK: "KENDRA#PMBJK00123",
      GSI2PK: "PIN3#400",
      GSI2SK: "PIN#400076#PMBJK00123",
    });
  });
  it("rejects invalid PINs", () => {
    expect(kendraItem({ ...kendra, pin: "40007" }).ok).toBe(false);
    expect(kendraItem({ ...kendra, pin: "040007" }).ok).toBe(false);
  });
});

const item = (i: number): Item => ({ PK: `P#${i}`, SK: "S" });

describe("BatchWriter", () => {
  it("sends chunks of at most 25 and counts written items", async () => {
    const sizes: number[] = [];
    const w = new BatchWriter(async (items) => {
      sizes.push(items.length);
      return [];
    }, 0);
    for (let i = 0; i < 60; i++) await w.add(item(i));
    await w.flush();
    expect(sizes).toEqual([BATCH_SIZE, BATCH_SIZE, 10]);
    expect(w.written).toBe(60);
  });
  it("retries unprocessed items", async () => {
    let calls = 0;
    const w = new BatchWriter(async (items) => (++calls === 1 ? items.slice(0, 2) : []), 0);
    for (let i = 0; i < 5; i++) await w.add(item(i));
    await w.flush();
    expect(calls).toBe(2);
    expect(w.written).toBe(5);
  });
  it("deduplicates keys within a batch", async () => {
    const sent: Item[] = [];
    const w = new BatchWriter(async (items) => {
      sent.push(...items);
      return [];
    }, 0);
    await w.add({ PK: "A", SK: "1", v: 1 });
    await w.add({ PK: "A", SK: "1", v: 2 });
    await w.flush();
    expect(sent).toEqual([{ PK: "A", SK: "1", v: 2 }]);
  });
  it("gives up after repeated unprocessed items", async () => {
    const w = new BatchWriter(async (items) => items, 0);
    await w.add(item(1));
    await expect(w.flush()).rejects.toThrow(/unprocessed/);
  });
});

describe("loadRows", () => {
  it("counts valid and invalid rows and reports line numbers", async () => {
    async function* rows(): AsyncGenerator<unknown> {
      yield kendra;
      yield { ...kendra, pin: "bad" };
      yield { ...kendra, kendra_id: "PMBJK00124" };
    }
    const counts: EtlCounts = { generics: 0, brands: 0, kendras: 0, invalid: 0 };
    const writer = new BatchWriter(async () => [], 0);
    const invalidLines: number[] = [];
    await loadRows("kendras.csv", rows(), writer, counts, (line) => invalidLines.push(line));
    await writer.flush();
    expect(counts).toEqual({ generics: 0, brands: 0, kendras: 2, invalid: 1 });
    expect(invalidLines).toEqual([3]);
    expect(writer.written).toBe(2);
  });
});
