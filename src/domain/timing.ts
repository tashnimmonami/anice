export const phases = ["focus", "short-break", "long-break"] as const;
export type PomodoroPhase = (typeof phases)[number];
export type TimerKind = PomodoroPhase | "stopwatch";
export type TimerOutcome = "completed" | "cancelled" | "interrupted";

export const timerLabels: Record<TimerKind, string> = {
  focus: "Focus",
  "short-break": "Short break",
  "long-break": "Long break",
  stopwatch: "Stopwatch",
};

export interface TimingSettings {
  minutes: Record<PomodoroPhase, number>;
  longBreakEvery: number;
  zones: string[];
}

export interface ClockSample {
  wall: number;
  monotonic: number;
  clockId: string;
  away: boolean;
}

export interface TimerTransition {
  type: "start" | "pause" | "resume" | TimerOutcome;
  at: number;
  elapsedMs: number;
}

interface Session {
  id: string;
  kind: TimerKind;
  goal: string;
  startedAt: number;
  durationMs?: number;
  elapsedMs: number;
  transitions: TimerTransition[];
}

export interface ActiveTimer extends Session {
  anchor?: ClockSample;
}

export interface TimerSession extends Session {
  outcome: TimerOutcome;
  endedAt: number;
}

export interface TimingState {
  settings: TimingSettings;
  active?: ActiveTimer;
  nextPhase: PomodoroPhase;
  focuses: number;
}

export interface TimingSnapshot extends TimingState {
  history: TimerSession[];
}

export type TimingArchive = Omit<TimingSnapshot, "active">;

export type TimerCommand =
  | { type: "start"; kind: TimerKind; goal: string }
  | { type: "pause" | "resume" | "stop" | "reset"; id: string }
  | { type: "observe"; checkpoint: boolean; id: string; anchor: ClockSample }
  | { type: "settings"; settings: Partial<TimingSettings> };

export interface TimerPort {
  readTiming(): Promise<TimingSnapshot>;
  applyTiming(command: TimerCommand, sample: ClockSample): Promise<void>;
}

export const defaultTiming: TimingState = {
  settings: {
    minutes: { focus: 25, "short-break": 5, "long-break": 15 },
    longBreakEvery: 4,
    zones: ["UTC", "America/New_York", "Asia/Tokyo"],
  },
  nextPhase: "focus",
  focuses: 0,
};

export function namedZone(zone: string) {
  const value = zone.trim();
  if (!/^[a-z][a-z0-9_+.-]*(?:\/[a-z0-9_+.-]+)*$/i.test(value))
    throw new Error("Enter a named time zone such as Asia/Kolkata.");
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: value,
    }).resolvedOptions().timeZone;
  } catch {
    throw new Error("Enter a valid named time zone such as Asia/Kolkata.");
  }
}

export function checkTimingSettings(settings: TimingSettings) {
  if (
    phases.some(
      (phase) =>
        !Number.isInteger(settings.minutes[phase]) ||
        settings.minutes[phase] < 1 ||
        settings.minutes[phase] > 180,
    )
  )
    throw new Error("Use a duration from 1 to 180 minutes for each phase.");
  if (
    !Number.isInteger(settings.longBreakEvery) ||
    settings.longBreakEvery < 1 ||
    settings.longBreakEvery > 12
  )
    throw new Error("Use a long-break interval from 1 to 12 focus sessions.");
  if (settings.zones.length > 12)
    throw new Error("Save up to 12 world clocks.");
  const zones = [...new Set(settings.zones.map(namedZone))];
  return { ...settings, zones };
}

export function timerElapsed(timer: ActiveTimer, now: ClockSample) {
  const { anchor } = timer;
  if (!anchor) return { elapsedMs: timer.elapsedMs, interrupted: false };
  const wall = now.wall - anchor.wall;
  const monotonic = now.monotonic - anchor.monotonic;
  const sameClock = now.clockId === anchor.clockId;
  if (!sameClock && wall < -1000 && monotonic < 0)
    return { elapsedMs: timer.elapsedMs, interrupted: true };
  // A visible document trusts its monotonic clock. A suspended document may
  // need elapsed wall time on platforms that stop the monotonic clock in sleep.
  const delta = sameClock
    ? Math.max(0, monotonic, anchor.away ? wall : 0)
    : Math.max(0, monotonic, anchor.away || monotonic < 0 ? wall : 0);
  return { elapsedMs: Math.floor(timer.elapsedMs + delta), interrupted: false };
}

interface TimingResult {
  state: TimingState;
  finished?: TimerSession;
  refused?: string;
}

function complete(
  state: TimingState,
  timer: ActiveTimer,
  outcome: TimerOutcome,
  elapsedMs: number,
  endedAt: number,
): TimingResult {
  const timestamp = Math.max(timer.startedAt, endedAt);
  const finished: TimerSession = {
    id: timer.id,
    kind: timer.kind,
    goal: timer.goal,
    startedAt: timer.startedAt,
    durationMs: timer.durationMs,
    outcome,
    endedAt: timestamp,
    elapsedMs,
    transitions: [
      ...timer.transitions,
      { type: outcome, at: timestamp, elapsedMs },
    ],
  };
  const next = { ...state, active: undefined };
  if (outcome === "completed") {
    if (timer.kind === "focus") {
      next.focuses = Math.min(next.focuses + 1, 12);
      next.nextPhase =
        next.focuses >= state.settings.longBreakEvery
          ? "long-break"
          : "short-break";
    } else if (timer.kind !== "stopwatch") {
      next.nextPhase = "focus";
      if (timer.kind === "long-break") next.focuses = 0;
    }
  } else if (timer.kind !== "stopwatch") {
    next.nextPhase = timer.kind;
  }
  return { state: next, finished };
}

export function transitionTimer(
  state: TimingState,
  command: TimerCommand,
  now: ClockSample,
  id: () => string,
): TimingResult {
  const timer = state.active;
  if ("id" in command && command.id !== timer?.id) return { state };
  if (
    command.type === "observe" &&
    (timer?.anchor?.clockId !== command.anchor.clockId ||
      timer.anchor.monotonic !== command.anchor.monotonic ||
      timer.anchor.away !== command.anchor.away ||
      timer.anchor.wall !== command.anchor.wall)
  )
    return { state };
  let elapsed = timer ? timerElapsed(timer, now) : undefined;
  let result: TimingResult = { state };
  if (timer && elapsed) {
    if (elapsed.interrupted) {
      result = complete(
        state,
        timer,
        "interrupted",
        elapsed.elapsedMs,
        now.wall,
      );
      elapsed = undefined;
    } else if (
      timer.durationMs !== undefined &&
      elapsed.elapsedMs >= timer.durationMs
    ) {
      const overtime = elapsed.elapsedMs - timer.durationMs;
      result = complete(
        state,
        timer,
        "completed",
        timer.durationMs,
        now.wall - overtime,
      );
      elapsed = undefined;
    }
  }
  let current = result.state;
  if (command.type === "observe") {
    if (
      command.checkpoint &&
      current.active?.anchor &&
      elapsed &&
      (current.active.anchor.clockId !== now.clockId ||
        current.active.anchor.monotonic <= now.monotonic)
    ) {
      current = {
        ...current,
        active: {
          ...current.active,
          elapsedMs: elapsed.elapsedMs,
          anchor: now,
        },
      };
    }
    return { ...result, state: current };
  }
  if (command.type === "settings") {
    return {
      ...result,
      state: {
        ...current,
        settings: checkTimingSettings({
          ...current.settings,
          ...command.settings,
        }),
      },
    };
  }
  if (command.type === "start") {
    if (current.active)
      return { ...result, refused: "Finish or reset the active timer first." };
    if (command.goal.trim().length > 240)
      throw new Error("Use a goal up to 240 characters.");
    const active: ActiveTimer = {
      id: id(),
      kind: command.kind,
      goal: command.goal.trim(),
      startedAt: now.wall,
      durationMs:
        command.kind === "stopwatch"
          ? undefined
          : current.settings.minutes[command.kind] * 60000,
      elapsedMs: 0,
      anchor: now,
      transitions: [{ type: "start", at: now.wall, elapsedMs: 0 }],
    };
    return { ...result, state: { ...current, active } };
  }
  if (!current.active || !elapsed) return result;
  const active = current.active;
  if (command.type === "reset" || command.type === "stop") {
    const outcome =
      command.type === "stop" && active.kind === "stopwatch"
        ? "completed"
        : "cancelled";
    return complete(current, active, outcome, elapsed.elapsedMs, now.wall);
  }
  if (
    (command.type === "pause" && !active.anchor) ||
    (command.type === "resume" && active.anchor)
  )
    return result;
  return {
    ...result,
    state: {
      ...current,
      active: {
        ...active,
        elapsedMs: elapsed.elapsedMs,
        anchor: command.type === "resume" ? now : undefined,
        transitions: [
          ...active.transitions,
          { type: command.type, at: now.wall, elapsedMs: elapsed.elapsedMs },
        ],
      },
    },
  };
}

export function timerDigits(ms: number, countdown = false) {
  const total = Math.max(
    0,
    countdown ? Math.ceil(ms / 1000) : Math.floor(ms / 1000),
  );
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = total % 60;
  return (
    (hours ? String(hours).padStart(2, "0") + ":" : "") +
    String(minutes).padStart(2, "0") +
    ":" +
    String(seconds).padStart(2, "0")
  );
}
