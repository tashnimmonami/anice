import { useEffect, useSyncExternalStore } from "react";
import {
  timerElapsed,
  type ClockSample,
  type ActiveTimer,
  type TimerCommand,
  type TimingSnapshot,
} from "../../domain/timing";
import { getLocalNotes } from "../local-notes/localNotes";

import { systemClock } from "../../platform/clock";

const clockId = crypto.randomUUID();
export function sampleClock(forceAway = false): ClockSample {
  return {
    clockId,
    wall: systemClock.wallTimeMs(),
    monotonic: performance.timeOrigin + systemClock.monotonicTimeMs(),
    away: forceAway || document.hidden,
  };
}

interface TimingView {
  snapshot?: TimingSnapshot;
  error?: string;
  pending?: boolean;
}

let view: TimingView = {};
let readSequence = 0;
const listeners = new Set<() => void>();

function publish(change: Partial<TimingView>) {
  view = { ...view, ...change };
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Local timing data could not be saved.";
}

export async function refreshTiming(clearError = false) {
  const sequence = ++readSequence;
  try {
    const snapshot = await getLocalNotes().storage.readTiming();
    if (readSequence === sequence)
      publish({ snapshot, ...(clearError && { error: undefined }) });
  } catch (error) {
    if (readSequence === sequence) publish({ error: errorMessage(error) });
  }
}

export function useTiming() {
  return useSyncExternalStore(subscribe, () => view);
}

export async function runTimer(command: TimerCommand) {
  if (view.pending) return false;
  publish({ pending: true, error: undefined });
  try {
    await getLocalNotes().storage.applyTiming(command, sampleClock());
    await refreshTiming();
    return true;
  } catch (error) {
    publish({ error: errorMessage(error) });
    return false;
  } finally {
    publish({ pending: false });
  }
}

export function TimingRuntime() {
  useEffect(() => {
    const storage = getLocalNotes().storage;
    type Observation = Extract<TimerCommand, { type: "observe" }>;
    let automaticPending = false;
    let queued:
      | {
          sample: ClockSample;
          command: Observation;
        }
      | undefined;
    let mounted = true;
    async function observe(sample: ClockSample, command: Observation) {
      if (automaticPending) {
        if (command.checkpoint) queued = { sample, command };
        return;
      }
      automaticPending = true;
      try {
        await storage.applyTiming(command, sample);
        if (mounted) await refreshTiming();
      } catch (error) {
        if (mounted) publish({ error: errorMessage(error) });
      } finally {
        automaticPending = false;
        if (queued && mounted) {
          const { sample, command } = queued;
          queued = undefined;
          const current = view.snapshot?.active;
          if (current?.id === command.id)
            track(current, sampleClock(sample.away), command.checkpoint);
        }
      }
    }

    const track = (
      timer: ActiveTimer,
      sample: ClockSample,
      checkpoint: boolean,
    ) => {
      if (timer.anchor)
        void observe(sample, {
          type: "observe",
          checkpoint,
          id: timer.id,
          anchor: timer.anchor,
        });
    };

    const tick = () => {
      const timer = view.snapshot?.active;
      if (!timer?.anchor) return;
      const now = sampleClock();
      const elapsed = timerElapsed(timer, now);
      if (
        elapsed.interrupted ||
        (timer.durationMs !== undefined &&
          elapsed.elapsedMs >= timer.durationMs)
      )
        track(timer, now, false);
      else if (
        !now.away &&
        now.clockId === timer.anchor.clockId &&
        now.monotonic - timer.anchor.monotonic >= 60_000
      )
        track(timer, now, true);
    };
    const checkpoint = (forceAway = false) => {
      const timer = view.snapshot?.active;
      const now = sampleClock(forceAway);
      if (timer?.anchor && (!now.away || timer.anchor.clockId === now.clockId))
        track(timer, now, true);
    };
    const visibility = () => checkpoint();
    const pagehide = () => checkpoint(true);
    const wake = () => {
      void refreshTiming().then(() => {
        if (mounted) tick();
      });
    };
    const reopen = () => {
      void refreshTiming().then(() => {
        if (mounted) checkpoint();
      });
    };

    const unsubscribe = storage.subscribe((kind, remote) => {
      if (kind === "timing" && remote) wake();
      if (kind === "organization" && !view.snapshot?.active)
        void refreshTiming();
    });
    const interval = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("resume", reopen);
    window.addEventListener("pagehide", pagehide);
    window.addEventListener("pageshow", reopen);
    window.addEventListener("focus", wake);
    reopen();
    return () => {
      mounted = false;
      unsubscribe();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("resume", reopen);
      window.removeEventListener("pagehide", pagehide);
      window.removeEventListener("pageshow", reopen);
      window.removeEventListener("focus", wake);
    };
  }, []);
  return null;
}
