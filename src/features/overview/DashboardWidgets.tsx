import { useEffect, useState } from "react";
import { Link } from "react-router";
import { countdownStatus, type Countdown } from "../../domain/countdowns";
import {
  displayMoment,
  localZone,
  matchesTask,
  taskPriorities,
  type TaskRecord,
} from "../../domain/tasks";
import type { NoteRecord, WorkspaceId } from "../../domain/workspace";
import { systemClock } from "../../platform/clock";
import { Button } from "../../ui/Primitives";
import {
  getLocalNotes,
  readCommittedNoteSummary,
} from "../local-notes/localNotes";
import { noteHref } from "../local-notes/organization";
import { refreshTiming, useTiming } from "../timing/TimingRuntime";
import { Clocks, Pomodoro, Stopwatch } from "../timing/TimingWidgets";
import type { DashboardSize } from "./dashboardLayout";
import type { DashboardData } from "./useDashboardWorkspace";

const visibleRows: Record<DashboardSize, number> = {
  small: 3,
  medium: 6,
  large: 10,
};

function useWallClock() {
  const [now, setNow] = useState(systemClock.wallTimeMs);
  useEffect(() => {
    const refresh = () => setNow(systemClock.wallTimeMs());
    const timer = window.setInterval(refresh, 1000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  return now;
}

const taskHref = (workspace: WorkspaceId, query: Record<string, string> = {}) =>
  "/tasks?" + new URLSearchParams({ workspace, ...query });

const notesHref = (workspace: WorkspaceId) =>
  "/notes?" + new URLSearchParams({ workspace });

export function QuickNote({ data }: { data: DashboardData }) {
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState<NoteRecord>();
  const [error, setError] = useState(false);
  return (
    <form
      className="organization-form"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const text = String(new FormData(form).get("capture") ?? "").trim();
        if (!text || pending) return;
        setPending(true);
        setError(false);
        setSaved(undefined);
        void getLocalNotes()
          .capture(data.workspace.id, text)
          .then((note) => {
            form.reset();
            setSaved(note);
          })
          .catch(() => setError(true))
          .finally(() => setPending(false));
      }}
    >
      <label>
        Capture a thought, link or idea
        <textarea name="capture" rows={3} required readOnly={pending} />
      </label>
      <div className="actions">
        <Button className="primary" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save to Inbox"}
        </Button>
        {saved && (
          <span role="status">
            Saved to Inbox.{" "}
            <Link to={noteHref(saved.noteId)}>Open saved note</Link>
          </span>
        )}
      </div>
      {error && (
        <p role="alert">
          The note could not be saved. Your draft is ready to retry.
        </p>
      )}
    </form>
  );
}

function PinnedTitle({ note }: { note: NoteRecord }) {
  const [result, setResult] = useState<{ title: string } | { error: true }>();
  const { workspaceId, noteId } = note;
  useEffect(() => {
    let active = true;
    const { storage } = getLocalNotes();
    void readCommittedNoteSummary(storage, { workspaceId, noteId })
      .then(({ title }) => {
        if (active) setResult({ title });
      })
      .catch(() => {
        if (active) setResult({ error: true });
      });
    return () => {
      active = false;
    };
  }, [workspaceId, noteId]);
  if (!result) return <span role="status">Loading note title…</span>;
  return (
    <Link to={noteHref(noteId)}>
      {"title" in result
        ? result.title
        : "Open pinned note (title unavailable)"}
    </Link>
  );
}

export function PinnedNotes({
  data,
  size,
}: {
  data: DashboardData;
  size: DashboardSize;
}) {
  const pinned = data.notes
    .filter((note) => note.pinned && !note.archived)
    .sort(
      (a, b) => (b.modifiedAt ?? b.createdAt) - (a.modifiedAt ?? a.createdAt),
    );
  return (
    <>
      {pinned.length ? (
        <ul className="dashboard-widget-list">
          {pinned.slice(0, visibleRows[size]).map((note) => (
            <li key={note.noteId + ":" + (note.modifiedAt ?? note.createdAt)}>
              <PinnedTitle note={note} />
            </li>
          ))}
        </ul>
      ) : (
        <p>Pin a note from its organization controls to see it here.</p>
      )}
      <Link to={notesHref(data.workspace.id)}>Open Local notes</Link>
    </>
  );
}

function TodayTask({
  task,
  workspace,
}: {
  task: TaskRecord;
  workspace: WorkspaceId;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  return (
    <li className="dashboard-task">
      <Link to={taskHref(workspace, { task: task.id })}>{task.title}</Link>
      <Button
        className="secondary"
        aria-label={"Complete " + task.title}
        disabled={pending}
        onClick={() => {
          setPending(true);
          setError("");
          void getLocalNotes()
            .storage.saveTask(workspace, { ...task, status: "completed" }, task)
            .catch((reason: unknown) => {
              setError(
                reason instanceof Error
                  ? reason.message
                  : "The task could not be completed.",
              );
            })
            .finally(() => setPending(false));
        }}
      >
        Complete
      </Button>
      {error && <p role="alert">{error}</p>}
    </li>
  );
}

export function TodayTasks({
  data,
  size,
}: {
  data: DashboardData;
  size: DashboardSize;
}) {
  const now = useWallClock();
  const zone = localZone();
  const tasks = data.tasks
    .filter((task) => matchesTask(task, "today", now, zone))
    .sort(
      (a, b) =>
        taskPriorities.indexOf(b.priority) -
          taskPriorities.indexOf(a.priority) ||
        (a.due?.kind === "time" ? a.due.at : Infinity) -
          (b.due?.kind === "time" ? b.due.at : Infinity) ||
        a.title.localeCompare(b.title),
    );
  return (
    <>
      {tasks.length ? (
        <ul className="dashboard-widget-list">
          {tasks.slice(0, visibleRows[size]).map((task) => (
            <TodayTask
              key={task.id}
              task={task}
              workspace={data.workspace.id}
            />
          ))}
        </ul>
      ) : (
        <p>No tasks due today.</p>
      )}
      <Link to={taskHref(data.workspace.id, { view: "today" })}>
        Open Today in Tasks
      </Link>
    </>
  );
}

export function UpcomingEvents({
  data,
  size,
}: {
  data: DashboardData;
  size: DashboardSize;
}) {
  const now = useWallClock();
  const zone = localZone();
  const events = data.tasks
    .flatMap((task) =>
      task.status !== "completed" &&
      task.due?.kind === "time" &&
      task.due.at >= now
        ? [{ task, when: task.due }]
        : [],
    )
    .sort(
      (a, b) =>
        a.when.at - b.when.at || a.task.title.localeCompare(b.task.title),
    );
  return (
    <>
      {events.length ? (
        <ul className="dashboard-widget-list">
          {events.slice(0, visibleRows[size]).map(({ task, when }) => (
            <li key={task.id}>
              <Link to={taskHref(data.workspace.id, { task: task.id })}>
                {task.title}
              </Link>
              <time
                className="dashboard-detail"
                dateTime={new Date(when.at).toISOString()}
              >
                {displayMoment(when, zone)}
              </time>
            </li>
          ))}
        </ul>
      ) : (
        <p>No upcoming timed events in this workspace.</p>
      )}
      <Link to={taskHref(data.workspace.id, { view: "calendar" })}>
        Open Calendar
      </Link>
    </>
  );
}

const countdownHref = (workspace: WorkspaceId, id: string) =>
  taskHref(workspace, { target: "countdown:" + id });

function byCountdownDate(a: Countdown, b: Countdown) {
  const date = ({ target }: Countdown) =>
    target.kind === "date" ? target.date : target.local;
  return date(a).localeCompare(date(b)) || a.name.localeCompare(b.name);
}

export function Countdowns({
  data,
  size,
}: {
  data: DashboardData;
  size: DashboardSize;
}) {
  const now = useWallClock();
  const countdowns = data.countdowns
    .filter(({ archived, completed }) => !archived && !completed)
    .sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || byCountdownDate(a, b),
    );
  return (
    <>
      {countdowns.length ? (
        <ul className="dashboard-widget-list">
          {countdowns.slice(0, visibleRows[size]).map((countdown) => (
            <li
              key={countdown.id}
              className="dashboard-countdown"
              data-accent={countdown.accent}
            >
              <Link to={countdownHref(data.workspace.id, countdown.id)}>
                {countdown.name}
              </Link>
              <span className="dashboard-detail">
                {countdownStatus(countdown.target, false, now)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>No active countdowns.</p>
      )}
      <Link to={taskHref(data.workspace.id, { view: "countdowns" })}>
        Manage countdowns
      </Link>
    </>
  );
}

export function StudySummaries({
  data,
  size,
}: {
  data: DashboardData;
  size: DashboardSize;
}) {
  const now = useWallClock();
  const summaries = data.countdowns
    .flatMap((countdown) =>
      !countdown.archived && countdown.exam
        ? [{ countdown, exam: countdown.exam }]
        : [],
    )
    .sort(
      (a, b) =>
        Number(a.countdown.completed) - Number(b.countdown.completed) ||
        byCountdownDate(a.countdown, b.countdown),
    );
  function revisionHref(
    plan: NonNullable<NonNullable<Countdown["exam"]>["revisionPlan"]>,
  ) {
    if (plan.kind === "note") {
      const note = data.notes.find(({ noteId }) => noteId === plan.id);
      return note && noteHref(note.noteId);
    }
    if (data.tasks.some(({ id }) => id === plan.id))
      return taskHref(data.workspace.id, { task: plan.id });
  }
  return (
    <>
      {summaries.length ? (
        <ul className="dashboard-widget-list">
          {summaries.slice(0, visibleRows[size]).map(({ countdown, exam }) => {
            const plan = exam.revisionPlan && revisionHref(exam.revisionPlan);
            return (
              <li key={countdown.id}>
                <Link to={countdownHref(data.workspace.id, countdown.id)}>
                  {countdown.name}
                </Link>
                <span className="dashboard-detail">
                  {exam.subject} ·{" "}
                  {countdownStatus(countdown.target, countdown.completed, now)}
                </span>
                {plan ? (
                  <Link to={plan}>Open revision plan</Link>
                ) : (
                  <span className="dashboard-detail">
                    {exam.revisionPlan
                      ? "Revision plan unavailable"
                      : "No revision plan linked"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p>Study summaries appear when you save an examination countdown.</p>
      )}
      <Link to={taskHref(data.workspace.id, { view: "countdowns" })}>
        Open examination countdowns
      </Link>
    </>
  );
}

export function TimingWidget({
  tool,
}: {
  tool: "pomodoro" | "stopwatch" | "clocks";
}) {
  const { snapshot, pending = false, error } = useTiming();
  return (
    <>
      {error && (
        <div className="dashboard-widget-error">
          <p role="alert">{error}</p>
          <Button
            className="secondary"
            onClick={() => void refreshTiming(true)}
          >
            Retry timing
          </Button>
        </div>
      )}
      {!snapshot && !error && <p role="status">Loading timing tools…</p>}
      {snapshot &&
        (tool === "pomodoro" ? (
          <Pomodoro snapshot={snapshot} pending={pending} />
        ) : tool === "stopwatch" ? (
          <Stopwatch snapshot={snapshot} pending={pending} />
        ) : (
          <Clocks settings={snapshot.settings} pending={pending} />
        ))}
      <Link to="/timing">Open Timing</Link>
    </>
  );
}
