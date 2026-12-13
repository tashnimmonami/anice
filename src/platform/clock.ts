import type { ClockPort } from "./ports";

export const systemClock: ClockPort = {
  wallTimeMs: () => Date.now(),
  monotonicTimeMs: () => performance.now(),
};
