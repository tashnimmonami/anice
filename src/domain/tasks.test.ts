import { describe, expect, it } from "vitest";
import {
  anchorsFor,
  dueDay,
  matchesTask,
  nextOccurrence,
  taskMoment,
  type TaskFields,
  type TaskRecord,
} from "./tasks";
import type { TaskId } from "./workspace";

function task(fields: Partial<TaskFields> = {}): TaskRecord {
  const given: TaskFields = {
    title: "Task",
    status: "todo",
    priority: "normal",
    links: [],
    ...fields,
  };
  return {
    ...given,
    kind: "task",
    id: "task" as TaskId,
    createdAt: 1,
    revision: 1,
    occurrence: 1,
    anchors: anchorsFor(given, undefined),
  };
}

describe("task schedules", () => {
  it("keeps civil dates floating and converts exact events to the viewer's day", () => {
    const moment = taskMoment("2026-03-07T23:45", "America/New_York");
    const due = { kind: "time" as const, ...moment };
    expect(dueDay(due, "America/New_York")).toBe("2026-03-07");
    expect(dueDay(due, "UTC")).toBe("2026-03-08");
    const deadline = task({ deadline: "2026-03-07" });
    const instant = Date.parse("2026-03-08T04:30:00Z");
    expect(matchesTask(deadline, "today", instant, "America/New_York")).toBe(
      true,
    );
    expect(matchesTask(deadline, "overdue", instant, "UTC")).toBe(true);
    expect(
      matchesTask(task({ due }), "overdue", moment.at + 1, "America/New_York"),
    ).toBe(true);
  });

  it("anchors monthly recurrence to the original day and preserves stable identity", () => {
    const original = task({
      due: { kind: "date", date: "2026-01-31" },
      repeat: { unit: "month", interval: 1 },
    });
    const february = nextOccurrence(original);
    const march = nextOccurrence(february);
    expect(february.due).toEqual({ kind: "date", date: "2026-02-28" });
    expect(march.due).toEqual({ kind: "date", date: "2026-03-31" });
    expect(march).toMatchObject({ id: original.id, occurrence: 3 });
  });

  it("repeats at the original wall time across a DST gap and rejects nonexistent user input", () => {
    const original = task({
      due: {
        kind: "time",
        ...taskMoment("2026-03-01T02:30", "America/New_York"),
      },
      repeat: { unit: "week", interval: 1 },
    });
    expect(() => taskMoment("2026-03-08T02:30", "America/New_York")).toThrow(
      "does not exist",
    );
    const gap = nextOccurrence(original);
    expect(gap.due).toMatchObject({
      local: "2026-03-08T02:30",
      at: Date.parse("2026-03-08T07:30:00Z"),
    });
    expect(nextOccurrence(gap).due).toMatchObject({
      local: "2026-03-15T02:30",
      at: Date.parse("2026-03-15T06:30:00Z"),
    });
  });
});
