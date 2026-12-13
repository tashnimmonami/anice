import { describe, expect, it } from "vitest";
import {
  countdownStatus,
  countdownTarget,
  countdownWidgetSnapshot,
  normalizeCountdown,
} from "./countdowns";

describe("countdown dates", () => {
  it("counts civil days across both DST changes", () => {
    const zone = "America/New_York";
    const spring = countdownTarget("2026-03-09", "", zone);
    expect(
      countdownStatus(spring, false, Date.parse("2026-03-08T05:01Z")),
    ).toBe("1 day remaining");
    const autumn = countdownTarget("2026-11-02", "", zone);
    expect(
      countdownStatus(autumn, false, Date.parse("2026-11-01T04:01Z")),
    ).toBe("1 day remaining");
    expect(
      countdownStatus(autumn, false, Date.parse("2026-11-02T04:59Z")),
    ).toBe("1 day remaining");
    expect(
      countdownStatus(autumn, false, Date.parse("2026-11-02T05:00Z")),
    ).toBe("Today");
    expect(
      countdownStatus(autumn, false, Date.parse("2026-11-03T05:00Z")),
    ).toBe("Overdue");
  });

  it("holds calendar dates and reinterprets exact wall times when changing the event zone", () => {
    const now = Date.parse("2026-12-12T23:50Z");
    const london = countdownTarget("2026-12-13", "", "Europe/London");
    const kolkata = countdownTarget("2026-12-13", "", "Asia/Kolkata");
    expect(countdownStatus(london, false, now)).toBe("1 day remaining");
    expect(countdownStatus(kolkata, false, now)).toBe("Today");
    const exact = countdownTarget("2026-12-13", "03:00", "Asia/Kolkata");
    expect(countdownStatus(exact, false, now)).toBe("Overdue");
    expect(countdownStatus(exact, true, now)).toBe("Completed");
    expect(() => countdownTarget("2026-02-30", "", "UTC")).toThrow();
    expect(() => countdownTarget("2026-12-13", "", "Unknown/Zone")).toThrow();
    expect(() =>
      countdownTarget("2026-03-08", "02:30", "America/New_York"),
    ).toThrow(/does not exist/);
  });

  it("keeps legacy IDs and exact instants while excluding private fields from widget data", () => {
    const target = {
      local: "2026-12-12T12:00",
      zone: "UTC",
      at: Date.parse("2026-12-12T12:00Z"),
    };
    const record = normalizeCountdown({
      kind: "countdown",
      id: "an-existing-countdown",
      name: "Private",
      target,
    });
    expect(record).toMatchObject({
      id: "an-existing-countdown",
      target: { kind: "time", ...target },
    });
    expect(
      countdownWidgetSnapshot({
        ...record,
        category: "exam",
        exam: {
          subject: "Private subject",
          revisionPlan: { kind: "note", id: "private-note" },
        },
      }),
    ).toEqual({
      target: { kind: "time", at: target.at, zone: "UTC" },
      accent: "violet",
      completed: false,
    });
  });
});
