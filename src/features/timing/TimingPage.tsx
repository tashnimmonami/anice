import { useEffect, useRef, useState, type RefObject } from "react";
import { Link, useSearchParams } from "react-router";
import { Button, Card, Input } from "../../ui/Primitives";
import {
  phases,
  timerDigits,
  timerLabels,
  type TimingSettings,
  type TimingSnapshot,
} from "../../domain/timing";
import { createAmbientSound, type Sound } from "./ambientSound";
import { runTimer, useTiming } from "./TimingRuntime";
import { Clocks, Pomodoro, Stopwatch } from "./TimingWidgets";

function PomodoroSettings({
  settings,
  pending,
}: {
  settings: TimingSettings;
  pending: boolean;
}) {
  return (
    <details className="card timing-panel">
      <summary>Pomodoro settings</summary>
      <form
        className="timing-fields"
        onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const minutes = {
            focus: Number(fields.get("focus")),
            "short-break": Number(fields.get("short-break")),
            "long-break": Number(fields.get("long-break")),
          };
          void runTimer({
            type: "settings",
            settings: {
              minutes,
              longBreakEvery: Number(fields.get("longBreakEvery")),
            },
          });
        }}
      >
        {phases.map((phase) => (
          <label key={phase}>
            {timerLabels[phase]} minutes
            <Input
              type="number"
              name={phase}
              required
              min={1}
              max={180}
              defaultValue={settings.minutes[phase]}
            />
          </label>
        ))}
        <label>
          Focus sessions before a long break
          <Input
            type="number"
            name="longBreakEvery"
            required
            min={1}
            max={12}
            defaultValue={settings.longBreakEvery}
          />
        </label>
        <Button type="submit" disabled={pending}>
          Save Pomodoro settings
        </Button>
      </form>
    </details>
  );
}

const outcomes = {
  completed: "Completed",
  cancelled: "Cancelled",
  interrupted: "Interrupted",
};

function History({ history }: { history: TimingSnapshot["history"] }) {
  const [params] = useSearchParams();
  const selected = params.get("session");
  const matching = selected
    ? history.find(({ id }) => id === selected)
    : undefined;
  const sessions = matching
    ? [matching, ...history.filter(({ id }) => id !== selected)]
    : history;
  const [limit, setLimit] = useState(15);
  return (
    <Card className="timing-panel">
      <h2>Session history</h2>
      {selected && !matching && (
        <p role="status">This session is unavailable.</p>
      )}
      {history.length === 0 && <p>Finished sessions will appear here.</p>}
      {history.length > 0 && (
        <ol className="timing-history">
          {sessions.slice(0, limit).map((session) => (
            <li
              key={session.id}
              aria-current={selected === session.id ? "true" : undefined}
            >
              <strong>{timerLabels[session.kind]}</strong>
              <span>
                {outcomes[session.outcome]} · {timerDigits(session.elapsedMs)}
              </span>
              {session.goal && <span>{session.goal}</span>}
              <time dateTime={new Date(session.endedAt).toISOString()}>
                {new Date(session.endedAt).toLocaleString()}
              </time>
            </li>
          ))}
        </ol>
      )}
      {history.length > limit && (
        <Button onClick={() => setLimit(limit + 15)}>
          Show older sessions
        </Button>
      )}
    </Card>
  );
}

export function TimingPage() {
  const { snapshot, pending = false, error } = useTiming();
  return (
    <section className="timing-page">
      <header className="timing-header">
        <h1>Timing</h1>
        <Link className="action" to="/focus-room">
          Open Focus Room
        </Link>
      </header>
      {error && <p role="alert">{error}</p>}
      {!snapshot && !error && <p role="status">Loading timing tools…</p>}
      {snapshot && (
        <div className="timing-grid">
          <div className="timing-column">
            <Card className="timing-panel">
              <h2>Pomodoro</h2>
              <Pomodoro snapshot={snapshot} pending={pending} />
            </Card>
            <PomodoroSettings
              key={JSON.stringify([
                snapshot.settings.minutes,
                snapshot.settings.longBreakEvery,
              ])}
              settings={snapshot.settings}
              pending={pending}
            />
            <Card className="timing-panel">
              <h2>Stopwatch</h2>
              <Stopwatch snapshot={snapshot} pending={pending} />
            </Card>
          </div>
          <div className="timing-column">
            <Card className="timing-panel">
              <h2>Clocks</h2>
              <Clocks settings={snapshot.settings} pending={pending} />
            </Card>
            <History history={snapshot.history} />
          </div>
        </div>
      )}
    </section>
  );
}

function FocusRoomOptions({ room }: { room: RefObject<HTMLElement | null> }) {
  const [fullscreen, setFullscreen] = useState(false);
  const [sound, setSound] = useState<Sound | "off">("off");
  const [error, setError] = useState("");
  const audio = useRef<AudioContext | null>(null);

  useEffect(() => {
    const element = room.current;
    const changed = () => setFullscreen(document.fullscreenElement === element);
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      if (element && document.fullscreenElement === element)
        void document.exitFullscreen().catch(() => {});
      void audio.current?.close().catch(() => {});
      audio.current = null;
    };
  }, [room]);

  async function play(next: Sound | "off") {
    void audio.current?.close().catch(() => {});
    audio.current = null;
    setSound(next);
    setError("");
    if (next === "off") return;
    let context: AudioContext | undefined;
    try {
      context = createAmbientSound(next);
      audio.current = context;
      await context.resume();
    } catch {
      if (audio.current === context || !context) {
        void context?.close().catch(() => {});
        audio.current = null;
        setSound("off");
        setError("Ambient sound could not play.");
      }
    }
  }

  return (
    <>
      <div className="timing-actions focus-options">
        {typeof AudioContext !== "undefined" && (
          <label>
            Ambient sound
            <select
              value={sound}
              onChange={(event) =>
                void play(event.target.value as Sound | "off")
              }
            >
              <option value="off">Off</option>
              <option value="rain">Rain</option>
              <option value="wind">Wind</option>
            </select>
          </label>
        )}
        {document.fullscreenEnabled && (
          <Button
            onClick={() => {
              const change = fullscreen
                ? document.exitFullscreen()
                : room.current?.requestFullscreen();
              void change?.catch(() => setError("Fullscreen is unavailable."));
            }}
          >
            {fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          </Button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

export function FocusRoomPage() {
  const { snapshot, pending = false, error } = useTiming();
  const room = useRef<HTMLElement>(null);
  return (
    <section className="focus-room" ref={room}>
      <Link to="/timing" className="action focus-exit">
        Exit Focus Room
      </Link>
      <div className="focus-content">
        <h1>Focus Room</h1>
        {error && <p role="alert">{error}</p>}
        {!snapshot && !error && <p role="status">Loading timer…</p>}
        {snapshot && <Pomodoro snapshot={snapshot} pending={pending} minimal />}
        <FocusRoomOptions room={room} />
      </div>
    </section>
  );
}
