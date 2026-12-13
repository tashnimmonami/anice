import { useEffect, useState } from "react";
import { systemClock } from "../../platform/clock";

export function usePlanningClock(active = true) {
  const [now, setNow] = useState(systemClock.wallTimeMs);
  useEffect(() => {
    if (!active) return;
    const update = () => setNow(systemClock.wallTimeMs());
    const timer = window.setInterval(update, 1000);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("pageshow", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("pageshow", update);
    };
  }, [active]);
  return now;
}
