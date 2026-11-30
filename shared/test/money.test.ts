import { describe, expect, it } from "bun:test";
import { dosesPerDay, formatINR, monthlyPaise, resolveDosesPerDay, rupeesToPaise, unitPaise } from "../src/money.js";

describe("rupeesToPaise", () => {
  it("converts strings exactly", () => {
    expect(rupeesToPaise("47.00")).toBe(4700);
    expect(rupeesToPaise("10")).toBe(1000);
    expect(rupeesToPaise("0.1")).toBe(10);
    expect(rupeesToPaise("₹1,250.50")).toBe(125050);
    expect(rupeesToPaise("1.15")).toBe(115);
  });
  it("converts numbers", () => {
    expect(rupeesToPaise(47)).toBe(4700);
    expect(rupeesToPaise(19.99)).toBe(1999);
  });
  it("rejects invalid amounts", () => {
    expect(() => rupeesToPaise("abc")).toThrow();
    expect(() => rupeesToPaise("1.234")).toThrow();
    expect(() => rupeesToPaise(-1)).toThrow();
  });
});

describe("unitPaise", () => {
  it("rounds to an integer per unit", () => {
    expect(unitPaise(4700, 10)).toBe(470);
    expect(unitPaise(1000, 15)).toBe(67);
    expect(Number.isInteger(unitPaise(999, 7))).toBe(true);
  });
  it("rejects bad pack sizes and fractional paise", () => {
    expect(() => unitPaise(1000, 0)).toThrow();
    expect(() => unitPaise(10.5, 10)).toThrow();
  });
});

describe("monthlyPaise", () => {
  it("unit × doses × 30", () => {
    expect(monthlyPaise(470, 2)).toBe(28200);
    expect(monthlyPaise(470, 0)).toBe(0);
  });
});

describe("dosesPerDay", () => {
  const cases: Array<[string, number | null]> = [
    ["1-0-1", 2],
    ["1-1-1", 3],
    ["0-0-1", 1],
    ["1 - 0 - 1", 2],
    ["1-1-1-1", 4],
    ["½-0-½", 1],
    ["OD", 1],
    ["BD", 2],
    ["B.D.", 2],
    ["BID", 2],
    ["TDS", 3],
    ["TID", 3],
    ["QID", 4],
    ["HS", 1],
    ["SOS", 0],
    ["as directed", null],
    ["", null],
  ];
  for (const [raw, expected] of cases) {
    it(`${JSON.stringify(raw)} → ${expected}`, () => expect(dosesPerDay(raw)).toBe(expected));
  }
  it("unknown defaults to 1 and is flagged", () => {
    expect(resolveDosesPerDay("as directed")).toEqual({ value: 1, assumed: true });
    expect(resolveDosesPerDay(undefined)).toEqual({ value: 1, assumed: true });
    expect(resolveDosesPerDay("BD")).toEqual({ value: 2, assumed: false });
  });
});

describe("formatINR", () => {
  it("uses Indian digit grouping", () => {
    expect(formatINR(11550000)).toBe("₹1,15,500");
    expect(formatINR(4750)).toBe("₹47.50");
    expect(formatINR(0)).toBe("₹0");
  });
  it("rejects fractional paise", () => {
    expect(() => formatINR(1.5)).toThrow();
  });
});
