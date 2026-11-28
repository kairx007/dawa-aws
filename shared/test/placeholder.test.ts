import { describe, it, expect } from "bun:test";
import { SHARED_VERSION } from "../src/index.js";

describe("@ds/shared placeholder", () => {
  it("exports a version string", () => {
    expect(SHARED_VERSION).toBe("0.0.0");
  });
});
