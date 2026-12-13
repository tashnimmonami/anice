import { useEffect, useId, useMemo, useState } from "react";
import { Button, Input } from "../../ui/Primitives";
import {
  namedZone,
  phases,
  timerDigits,
  timerElapsed,
  timerLabels,
  type ActiveTimer,
  type PomodoroPhase,
  type TimingSettings,
  type TimingSnapshot,
} from "../../domain/timing";
import { runTimer, sampleClock } from "./TimingRuntime";

function useDisplayClock() {
  const [sample, setSample] = useState(sampleClock);
  useEffect(() => {
    const tick = () => setSample(sampleClock());
    const interval = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return sample;
}

function TimerValue({
  timer,
  initial,
  label,
}: {
  timer?: ActiveTimer;
  initial: number;
  label: string;
}) {
  const now = useDisplayClock();
  const elapsed = timer ? timerElapsed(timer, now).elapsedMs : 0;
  const duration = timer ? timer.durationMs : initial;
  return (
    <p role="timer" aria-label={label} className="timing-digits">
      {timerDigits(
        duration === undefined ? elapsed : duration - elapsed,
        duration !== undefined,
      )}
    </p>
  );
}

function TimerControls({
  timer,
  pending,
}: {
  timer: ActiveTimer;
  pending: boolean;
}) {
  return (
    <div className="timing-actions">
      <Button
        className="primary"
        disabled={pending}
        onClick={() =>
          void runTimer({
            type: timer.anchor ? "pause" : "resume",
            id: timer.id,
          })
        }
      >
        {timer.anchor ? "Pause" : "Resume"}
      </Button>
      {timer.kind === "stopwatch" && (
        <Button
          disabled={pending}
          onClick={() => void runTimer({ type: "stop", id: timer.id })}
        >
          Stop stopwatch
        </Button>
      )}
      <Button
        disabled={pending}
        onClick={() => void runTimer({ type: "reset", id: timer.id })}
      >
        Reset
      </Button>
    </div>
  );
}

export function Pomodoro({
  snapshot,
  pending,
  minimal = false,
}: {
  snapshot: TimingSnapshot;
  pending: boolean;
  minimal?: boolean;
}) {
  const [selection, select] = useState<PomodoroPhase>();
  const [goal, setGoal] = useState("");
  const stopwatch = snapshot.active?.kind === "stopwatch";
  const timer = stopwatch ? undefined : snapshot.active;
  const phase = timer
    ? (timer.kind as PomodoroPhase)
    : (selection ?? snapshot.nextPhase);
  const goalId = useId();
  return (
    <>
      {minimal ? (
        <h2>{timerLabels[phase]}</h2>
      ) : (
        <div
          className="timing-actions"
          role="group"
          aria-label="Pomodoro phase"
        >
          {phases.map((kind) => (
            <Button
              key={kind}
              aria-pressed={phase === kind}
              disabled={!!timer || pending}
              onClick={() => select(kind)}
            >
              {timerLabels[kind]}
            </Button>
          ))}
        </div>
      )}
      <TimerValue
        timer={timer}
        initial={snapshot.settings.minutes[phase] * 60_000}
        label="Pomodoro time remaining"
      />
      {!timer &&
        snapshot.history[0] &&
        snapshot.history[0].kind !== "stopwatch" && (
          <p role="status">
            {timerLabels[snapshot.history[0].kind]} session{" "}
            {snapshot.history[0].outcome}.
          </p>
        )}
      {timer ? (
        <>
          <p role="status">
            {timer.anchor ? "Running" : "Paused"}
            {timer.goal && <> · {timer.goal}</>}
          </p>
          <TimerControls timer={timer} pending={pending} />
        </>
      ) : (
        <form
          className="timing-start"
          onSubmit={(event) => {
            event.preventDefault();
            void runTimer({ type: "start", kind: phase, goal }).then(
              (started) => {
                if (started) {
                  select(undefined);
                  setGoal("");
                }
              },
            );
          }}
        >
          <label htmlFor={goalId}>
            Session goal <span>(optional)</span>
          </label>
          <Input
            id={goalId}
            maxLength={240}
            value={goal}
            onChange={(event) => setGoal(event.target.value)}
          />
          <Button
            type="submit"
            className="primary"
            disabled={stopwatch || pending}
          >
            Start {timerLabels[phase].toLowerCase()}
          </Button>
          {stopwatch && (
            <p role="status">
              Stop or reset the active stopwatch to start a session.
            </p>
          )}
        </form>
      )}
    </>
  );
}

export function Stopwatch({
  snapshot,
  pending,
}: {
  snapshot: TimingSnapshot;
  pending: boolean;
}) {
  const timer =
    snapshot.active?.kind === "stopwatch" ? snapshot.active : undefined;
  return (
    <>
      <TimerValue timer={timer} initial={0} label="Stopwatch elapsed time" />
      {timer ? (
        <>
          <p role="status">{timer.anchor ? "Running" : "Paused"}</p>
          <TimerControls timer={timer} pending={pending} />
        </>
      ) : (
        <Button
          className="primary"
          disabled={!!snapshot.active || pending}
          onClick={() =>
            void runTimer({ type: "start", kind: "stopwatch", goal: "" })
          }
        >
          Start stopwatch
        </Button>
      )}
      {snapshot.active && !timer && (
        <p role="status">
          Reset or finish the active Pomodoro to start the stopwatch.
        </p>
      )}
    </>
  );
}

function ClockReadings({ zones }: { zones: string[] }) {
  const { wall } = useDisplayClock();
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const format = useMemo(
    () =>
      new Map(
        [localZone, ...zones].map((timeZone) => [
          timeZone,
          new Intl.DateTimeFormat(undefined, {
            timeZone,
            timeStyle: "medium",
            dateStyle: "long",
          }),
        ]),
      ),
    [localZone, zones],
  );
  return (
    <>
      <div className="timing-local-clock">
        <h3>Local clock</h3>
        <p>{localZone}</p>
        <time dateTime={new Date(wall).toISOString()}>
          {format.get(localZone)?.format(wall)}
        </time>
      </div>
      <h3>World clocks</h3>
      {zones.length === 0 && <p>No world clocks added.</p>}
      {zones.map((zone) => (
        <div key={zone} className="timing-world-clock">
          <div>
            <strong>{zone}</strong>
            <br />
            <time dateTime={new Date(wall).toISOString()}>
              {format.get(zone)?.format(wall)}
            </time>
          </div>
        </div>
      ))}
    </>
  );
}

export function Clocks({
  settings,
  pending,
}: {
  settings: TimingSettings;
  pending: boolean;
}) {
  const [zone, setZone] = useState("");
  const [error, setError] = useState("");
  const zoneId = useId();
  const zones = settings.zones;
  const updateZones = (zones: string[]) =>
    runTimer({ type: "settings", settings: { zones } });
  return (
    <>
      <ClockReadings zones={zones} />
      {zones.length > 0 && (
        <details>
          <summary>Remove world clocks</summary>
          <div className="timing-actions">
            {zones.map((name) => (
              <Button
                key={name}
                disabled={pending}
                onClick={() =>
                  void updateZones(zones.filter((item) => item !== name))
                }
              >
                Remove {name}
              </Button>
            ))}
          </div>
        </details>
      )}
      <form
        className="timing-start"
        onSubmit={(event) => {
          event.preventDefault();
          try {
            const candidate = namedZone(zone);
            if (zones.includes(candidate))
              throw new Error("This world clock is already saved.");
            setError("");
            void updateZones([...zones, candidate]).then((saved) => {
              if (saved) setZone("");
            });
          } catch (problem) {
            setError(
              problem instanceof Error
                ? problem.message
                : "Enter a valid named time zone.",
            );
          }
        }}
      >
        <label htmlFor={zoneId}>Named time zone</label>
        <Input
          id={zoneId}
          value={zone}
          placeholder="Asia/Kolkata"
          maxLength={100}
          required
          onChange={(event) => setZone(event.target.value)}
        />
        <Button type="submit" disabled={pending || zones.length >= 12}>
          Add world clock
        </Button>
        {zones.length >= 12 && <p>You can save up to 12 world clocks.</p>}
        {error && <p role="alert">{error}</p>}
      </form>
    </>
  );
}
