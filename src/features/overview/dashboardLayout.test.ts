import { describe, expect, it } from "vitest";
import {
  defaultDashboard,
  moveWidget,
  readDashboard,
  writeDashboard,
} from "./dashboardLayout";

describe("dashboard layout", () => {
  it("distinguishes a fresh dashboard from one the user emptied", () => {
    expect(readDashboard(null)).toEqual(defaultDashboard);
    expect(readDashboard(writeDashboard([]))).toEqual([]);
  });

  it("preserves extension IDs and sizes across reorder and storage", () => {
    const original = [
      ...defaultDashboard,
      { kind: "future-widget", size: "large" as const },
    ];
    const moved = moveWidget(original, "future-widget", "capture");
    expect(readDashboard(writeDashboard(moved))).toEqual([
      original[3],
      ...defaultDashboard,
    ]);
    expect(moveWidget(original, "missing", "capture")).toBe(original);
    expect(moveWidget(original, "capture", "capture")).toBe(original);
  });

  it("rejects incompatible layouts, duplicates and invalid sizes", () => {
    expect(() => readDashboard('{"version":2,"widgets":[]}')).toThrow();
    expect(() =>
      readDashboard(
        writeDashboard([...defaultDashboard, defaultDashboard[0]!]),
      ),
    ).toThrow();
    expect(() =>
      readDashboard(
        '{"version":1,"widgets":[{"kind":"capture","size":"huge"}]}',
      ),
    ).toThrow();
  });
});
