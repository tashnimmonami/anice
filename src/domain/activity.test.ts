import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import {
  activityDay,
  activityQuantity,
  activityStreaks,
  focusActivity,
} from "./activity";
import { hasWrittenChange, noteBody } from "./noteActivity";
import type { TimerSession } from "./timing";

describe("activity contributions", () => {
  const session: TimerSession = {
    id: "same-session",
    kind: "focus",
    goal: "Private goal",
    startedAt: Date.parse("2026-12-13T00:00Z"),
    endedAt: Date.parse("2026-12-13T00:25Z"),
    elapsedMs: 1_500_000,
    durationMs: 1_500_000,
    outcome: "completed",
    transitions: [],
  };

  it("identifies one focus completion with duration and no session goal", () => {
    const activity = focusActivity(session, "UTC")!;
    expect(activity.id).toBe(focusActivity(session, "Asia/Kolkata")?.id);
    expect(activityQuantity(activity, "focus")).toBe(1);
    expect(activityQuantity(activity, "study")).toBe(0);
    expect(activity.quantity).toBe(1_500_000);
    expect(JSON.stringify(activity)).not.toContain("Private goal");
    expect(
      focusActivity({ ...session, kind: "short-break" }, "UTC"),
    ).toBeUndefined();
    expect(
      focusActivity({ ...session, outcome: "cancelled" }, "UTC"),
    ).toBeUndefined();
  });

  it("keeps recorded dates and computes streaks through daylight saving changes", () => {
    expect(focusActivity(session, "UTC")?.day).toBe("2026-12-13");
    expect(activityDay(session.endedAt, "America/Los_Angeles")).toBe(
      "2026-12-12",
    );
    expect(
      activityStreaks(
        ["2026-03-07", "2026-03-08", "2026-03-09", "2026-03-09", "2026-03-12"],
        "2026-03-10",
      ),
    ).toEqual({ current: 3, longest: 3 });
  });

  it("detects written changes while ignoring marks and whitespace", () => {
    const doc = new Y.Doc();
    try {
      const block = new Y.XmlElement("paragraph");
      const text = new Y.XmlText("Real notes");
      block.insert(0, [text]);
      doc.getXmlFragment(noteBody).insert(0, [block]);
      const written = Y.encodeStateAsUpdate(doc);
      expect(hasWrittenChange([], written)).toBe(true);
      const before = Y.encodeStateVector(doc);
      text.format(0, 4, { bold: {} });
      text.insert(text.length, " ");
      expect(
        hasWrittenChange([written], Y.encodeStateAsUpdate(doc, before)),
      ).toBe(false);
      const formatted = Y.encodeStateAsUpdate(doc, before);
      const after = Y.encodeStateVector(doc);
      text.insert(text.length, "updated");
      expect(
        hasWrittenChange(
          [formatted, written],
          Y.encodeStateAsUpdate(doc, after),
        ),
      ).toBe(true);
    } finally {
      doc.destroy();
    }
  });
});
