import { describe, expect, it } from "vitest";
import { capabilities } from "./capabilities";

describe("capability registry", () => {
  it("assigns each implemented destination a unique identity and absolute route", () => {
    expect(new Set(capabilities.map((item) => item.id)).size).toBe(
      capabilities.length,
    );
    expect(new Set(capabilities.map((item) => item.path)).size).toBe(
      capabilities.length,
    );
    for (const item of capabilities) {
      expect(item.path).toMatch(/^\//);
      expect(item.title.trim()).not.toBe("");
      expect(item.summary.trim()).not.toBe("");
    }
  });
});
