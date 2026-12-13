import { describe, expect, it } from "vitest";
import {
  habitEntryId,
  habitOccurrence,
  habitReminder,
  habitStreak,
  linksProgress,
  reviseSchedule,
  type Habit,
  type HabitEntry,
} from "./planning";
import type { TaskId } from "./workspace";

const daily = { frequency: "daily", weekdays: [] } as const;
function habit(): Habit {
  return {
    kind: "habit",
    id: "habit",
    name: "Read",
    zone: "America/Los_Angeles",
    revision: 1,
    streak: "show",
    excuseSkips: true,
    grace: 1,
    schedules: [{ ...daily, weekdays: [], from: "2026-12-01" }],
  };
}

describe("habit occurrences", () => {
  it("preserves a partial first week and delays a weekly schedule change until Monday", () => {
    const value = habit();
    const weekly = { frequency: "weekly" as const, weekdays: [] };
    value.schedules = reviseSchedule(value, weekly, "2026-12-02");
    expect(habitOccurrence(value, "2026-12-02")?.period).toBe("2026-12-02");
    expect(habitOccurrence(value, "2026-12-06")?.period).toBe("2026-12-03");
    value.schedules = reviseSchedule(
      value,
      { frequency: "custom", weekdays: [2, 4] },
      "2026-12-05",
    );
    expect(habitOccurrence(value, "2026-12-06")?.period).toBe("2026-12-03");
    expect(habitOccurrence(value, "2026-12-07")).toBeUndefined();
    expect(habitOccurrence(value, "2026-12-08")?.period).toBe("2026-12-08");
  });

  it("keeps the named-zone reminder across a DST gap and observes the local midnight", () => {
    const value = habit();
    value.schedules = [
      {
        frequency: "daily",
        weekdays: [],
        reminder: "02:30",
        from: "2026-03-08",
      },
    ];
    expect(
      habitReminder(value, Date.parse("2026-03-08T07:59Z"), new Map()),
    ).toBe(false);
    expect(
      habitReminder(value, Date.parse("2026-03-08T10:29Z"), new Map()),
    ).toBe(false);
    expect(
      habitReminder(value, Date.parse("2026-03-08T10:30Z"), new Map()),
    ).toBe(true);
  });

  it("counts only completed occurrences and excuses skips separately from grace", () => {
    const value = habit();
    const entries = new Map<string, HabitEntry>();
    for (const [day, state] of [
      ["01", "completed"],
      ["02", "skipped"],
      ["04", "completed"],
    ] as const) {
      const period = "2026-12-" + day;
      const id = habitEntryId(value.id, period);
      entries.set(id, {
        kind: "habit-entry",
        id,
        habitId: value.id,
        state,
        period,
        day: period,
        revision: 1,
        at: 0,
      });
    }
    expect(habitStreak(value, "2026-12-05", entries)).toBe(2);
    expect(
      habitStreak({ ...value, excuseSkips: false }, "2026-12-05", entries),
    ).toBe(1);
    expect(habitStreak({ ...value, grace: 0 }, "2026-12-05", entries)).toBe(1);
  });

  it("requires an existing recurring task with a durable completion", () => {
    const taskId = "task" as TaskId;
    const links = [{ kind: "task" as const, id: taskId }];
    const event = {
      kind: "task-completion" as const,
      id: "event",
      taskId,
      occurrence: 1,
      completedAt: 10,
      previousStatus: "todo" as const,
      source: "status" as const,
      recurring: true,
    };
    expect(linksProgress(links, [event])).toEqual({ done: 0, total: 1 });
    expect(
      linksProgress(links, [
        event,
        { kind: "task", id: taskId, title: "Review", completed: false },
      ]),
    ).toEqual({ done: 1, total: 1 });
  });
});
