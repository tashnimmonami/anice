import { describe, expect, it } from "vitest";
import {
  defaultTiming,
  namedZone,
  timerDigits,
  timerElapsed,
  transitionTimer,
  type ClockSample,
  type TimerCommand,
  type TimingState,
} from "./timing";

const sample = (
  seconds: number,
  overrides?: Partial<ClockSample>,
): ClockSample => ({
  wall: 1_000_000 + seconds * 1000,
  monotonic: 1_000_000 + seconds * 1000,
  away: false,
  clockId: "original",
  ...overrides,
});

function fixture() {
  let state: TimingState = {
    ...defaultTiming,
    settings: {
      ...defaultTiming.settings,
      minutes: { focus: 1, "short-break": 1, "long-break": 1 },
      longBreakEvery: 2,
    },
  };
  let sequence = 0;
  return {
    get state() {
      return state;
    },
    apply(
      command: TimerCommand | { type: "observe"; checkpoint: boolean },
      at: ClockSample,
    ) {
      const expected =
        command.type === "observe" && !("id" in command)
          ? {
              ...command,
              id: state.active?.id ?? "",
              anchor: state.active?.anchor ?? at,
            }
          : command;
      const result = transitionTimer(state, expected, at, () =>
        String(++sequence),
      );
      state = result.state;
      return result;
    },
  };
}

describe("durable timing", () => {
  it("counts active segments and ignores forward and backward foreground wall-clock changes", () => {
    const timer = fixture();
    timer.apply({ type: "start", kind: "stopwatch", goal: "" }, sample(0));
    timer.apply({ type: "pause", id: "1" }, sample(12, { wall: 6_000_000 }));
    expect(timer.state.active?.elapsedMs).toBe(12_000);
    timer.apply({ type: "resume", id: "1" }, sample(30, { wall: 200 }));
    const stopped = timer.apply(
      { type: "stop", id: "1" },
      sample(33, { wall: 3200 }),
    );
    expect(stopped.finished).toMatchObject({
      id: "1",
      outcome: "completed",
      elapsedMs: 15_000,
    });
    expect(stopped.finished?.transitions.map(({ type }) => type)).toEqual([
      "start",
      "pause",
      "resume",
      "completed",
    ]);
  });

  it("recovers sleep when the monotonic clock stalls, and commits completion only once", () => {
    const timer = fixture();
    timer.apply({ type: "start", kind: "focus", goal: "Read" }, sample(0));
    timer.apply(
      { type: "observe", checkpoint: true },
      sample(4, { away: true }),
    );
    const woke = sample(80, { monotonic: sample(5).monotonic });
    const result = timer.apply({ type: "observe", checkpoint: true }, woke);
    expect(result.finished).toMatchObject({
      outcome: "completed",
      goal: "Read",
      elapsedMs: 60_000,
      endedAt: sample(60).wall,
    });
    expect(result.state.nextPhase).toBe("short-break");
    expect(
      timer.apply({ type: "observe", checkpoint: false }, woke).finished,
    ).toBeUndefined();
    expect(
      timer.apply({ type: "reset", id: "1" }, woke).finished,
    ).toBeUndefined();
  });

  it("recovers a running or paused timer after reopening, and records irrecoverable rollback as interrupted", () => {
    const timer = fixture();
    timer.apply({ type: "start", kind: "focus", goal: "" }, sample(0));
    const reopened = sample(15, { clockId: "reopened" });
    expect(timerElapsed(timer.state.active!, reopened).elapsedMs).toBe(15_000);
    timer.apply({ type: "pause", id: "1" }, reopened);
    expect(
      timerElapsed(timer.state.active!, sample(80, { clockId: "third" }))
        .elapsedMs,
    ).toBe(15_000);
    timer.apply({ type: "resume", id: "1" }, sample(80, { clockId: "third" }));
    const result = timer.apply(
      { type: "observe", checkpoint: true },
      sample(-60, { clockId: "restarted" }),
    );
    expect(result.finished).toMatchObject({
      outcome: "interrupted",
      elapsedMs: 15_000,
    });
    expect(result.state.nextPhase).toBe("focus");
  });

  it("uses the configured cycle, preserves cancellation, and blocks parallel or stale commands", () => {
    const timer = fixture();
    timer.apply({ type: "start", kind: "focus", goal: "" }, sample(0));
    expect(
      timer.apply({ type: "start", kind: "stopwatch", goal: "" }, sample(1))
        .refused,
    ).toBeDefined();
    timer.apply({ type: "observe", checkpoint: false }, sample(60));
    timer.apply({ type: "start", kind: "short-break", goal: "" }, sample(61));
    expect(
      timer.apply({ type: "reset", id: "1" }, sample(62)).finished,
    ).toBeUndefined();
    expect(
      timer.apply({ type: "reset", id: "2" }, sample(65)).finished?.outcome,
    ).toBe("cancelled");
    expect(timer.state.nextPhase).toBe("short-break");
    timer.apply({ type: "start", kind: "short-break", goal: "" }, sample(66));
    timer.apply({ type: "observe", checkpoint: false }, sample(126));
    expect(timer.state.nextPhase).toBe("focus");
    timer.apply({ type: "start", kind: "focus", goal: "" }, sample(127));
    timer.apply({ type: "observe", checkpoint: false }, sample(187));
    expect(timer.state.nextPhase).toBe("long-break");
    timer.apply({ type: "start", kind: "long-break", goal: "" }, sample(188));
    timer.apply({ type: "observe", checkpoint: false }, sample(248));
    expect(timer.state).toMatchObject({ nextPhase: "focus", focuses: 0 });
  });

  it("accepts named zones and formats sub-second countdowns and long elapsed times", () => {
    expect(namedZone("Pacific/Auckland")).toBe("Pacific/Auckland");
    expect(() => namedZone("+05:30")).toThrow();
    expect(() => namedZone("Nowhere/Example")).toThrow();
    expect(timerDigits(1, true)).toBe("00:01");
    expect(timerDigits(3_600_000)).toBe("01:00:00");
  });
});
