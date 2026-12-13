import { latestReviews, learningOf, dailyQueue } from "../../domain/learning";
import { planHref } from "../../domain/planning";
import { TaskBoard } from "./TaskBoard";
import { systemClock } from "../../platform/clock";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import type {
  LocalWorkspace,
  NoteRecord,
  NoteRef,
  WorkspaceId,
  WorkspaceItem,
} from "../../domain/workspace";
import {
  displayMoment,
  localZone,
  matchesTask,
  normalizeTask,
  taskPriorityLabels,
  taskStatusLabels,
  type TaskFields,
  type TaskRecord,
  type TaskCompletion,
} from "../../domain/tasks";
import {
  isNoteVisible,
  isWorkspaceVisible,
  searchableCollections,
  type Collection,
} from "../../domain/workspaceAccess";
import { taskNotifications } from "../../platform/taskNotifications";
import { Button } from "../../ui/Primitives";
import {
  getLocalNotes,
  readCommittedNoteSummary,
} from "../local-notes/localNotes";
import {
  noteHref,
  preferredWorkspace,
  rememberWorkspace,
} from "../local-notes/organization";
import { TaskCalendar } from "./TaskCalendar";
import { SavedTaskView, TaskCollections, taskScopes } from "./TaskCollections";
import { normalizeCountdown } from "../../domain/countdowns";
import {
  CountdownDetails,
  type CountdownLinkOption,
} from "./CountdownControls";
import { linkLabels, TaskEditor, type LinkOption } from "./TaskEditor";

type Inventory = {
  workspace?: WorkspaceId;
  workspaces: LocalWorkspace[];
  items: readonly WorkspaceItem[];
  notes: readonly NoteRecord[];
};
function failure(reason: unknown) {
  return reason instanceof Error
    ? reason.message
    : "The local task workspace is unavailable.";
}

function useInventory(requested: string | null, attempt: number) {
  const [inventory, setInventory] = useState<Inventory>();
  const [error, setError] = useState("");
  useEffect(() => {
    const { storage } = getLocalNotes();
    let active = true;
    let revision = 0;
    let timer: number | undefined;
    async function read() {
      const current = ++revision;
      try {
        const personal = await storage.openPersonalWorkspace();
        const workspaces = (await storage.listWorkspaces()).filter(
          isWorkspaceVisible,
        );
        const preferred = requested ?? preferredWorkspace() ?? personal.id;
        const workspace = (
          workspaces.find(({ id }) => id === preferred) ?? workspaces[0]
        )?.id;
        const [items, notes] = workspace
          ? await Promise.all([
              storage.listItems(workspace),
              storage.listNotes(workspace),
            ])
          : [[], []];
        if (active && current === revision) {
          const allowed = searchableCollections(
            items.filter(
              (item): item is Collection =>
                item.kind === "folder" || item.kind === "notebook",
            ),
          );
          setInventory({
            workspace,
            workspaces,
            items,
            notes: notes.filter(
              (note) =>
                note.trashedAt === undefined && isNoteVisible(note, allowed),
            ),
          });
          setError("");
        }
      } catch (reason) {
        if (active && current === revision) setError(failure(reason));
      }
    }
    void read();
    const unsubscribe = storage.subscribe((change) => {
      if (change === "history" || change === "timing") return;
      window.clearTimeout(timer);
      if (change === "updates")
        timer = window.setTimeout(() => void read(), 250);
      else void read();
    });
    function focus() {
      void read();
    }
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void read();
    }, 10000);
    window.addEventListener("focus", focus);
    return () => {
      active = false;
      unsubscribe();
      window.clearTimeout(timer);
      window.clearInterval(poll);
      window.removeEventListener("focus", focus);
    };
  }, [requested, attempt]);
  return { inventory, error };
}

function useNoteTitles(notes: Inventory["notes"] | undefined) {
  const [titles, setTitles] = useState(new Map<string, string>());
  const keys = JSON.stringify(
    (notes ?? []).map(({ noteId, workspaceId, modifiedAt }) => ({
      noteId,
      workspaceId,
      modifiedAt,
    })),
  );
  useEffect(() => {
    const refs = JSON.parse(keys) as NoteRef[];
    if (!refs.length) return;
    let active = true;
    const { storage } = getLocalNotes();
    void Promise.all(
      refs.map(async (note) => {
        try {
          const summary = await readCommittedNoteSummary(storage, note);
          return [note.noteId, summary.title] as const;
        } catch {
          return [note.noteId, "Untitled note"] as const;
        }
      }),
    ).then((entries) => {
      if (active) setTitles(new Map(entries));
    });
    return () => {
      active = false;
    };
  }, [keys]);
  return titles;
}

export function TasksPage() {
  const [params, setParams] = useSearchParams();
  const [attempt, setAttempt] = useState(0);
  const { inventory, error } = useInventory(params.get("workspace"), attempt);
  const [now, setNow] = useState(systemClock.wallTimeMs);
  const [edit, setEdit] = useState<{
    task?: TaskRecord;
    parent?: TaskRecord["id"];
  }>();
  const [saving, setSaving] = useState<TaskRecord["id"]>();
  const [actionError, setActionError] = useState("");
  const [message, setMessage] = useState("");
  const [permission, setPermission] = useState("");
  const [notifying, setNotifying] = useState(taskNotifications.enabled);
  const workspace = inventory?.workspace;
  const zone = localZone();
  const titles = useNoteTitles(inventory?.notes);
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
  useEffect(() => {
    let active = true;
    const show = () =>
      void taskNotifications.permission().then((status) => {
        if (active) {
          setPermission(status);
          setNotifying(taskNotifications.enabled());
        }
      });
    show();
    window.addEventListener("focus", show);
    return () => {
      active = false;
      window.removeEventListener("focus", show);
    };
  }, []);

  const items = inventory?.items ?? [];
  const learning = learningOf(items);
  let nextReview = Infinity;
  for (const review of latestReviews(learning).values())
    if (review.due > now) nextReview = Math.min(nextReview, review.due);
  const tasks = items.flatMap((item) =>
    item.kind === "task" ? [normalizeTask(item)] : [],
  );
  const projects = items.filter((item) => item.kind === "project");
  const countdowns = items
    .flatMap((item) =>
      item.kind === "countdown" ? [normalizeCountdown(item)] : [],
    )
    .sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) || a.name.localeCompare(b.name),
    );
  const savedViews = items.filter((item) => item.kind === "task-view");
  const collections = items.filter(
    (item): item is Collection =>
      item.kind === "folder" || item.kind === "notebook",
  );
  const permitted = searchableCollections(collections);
  const scope = params.get("view") ?? "all";
  const calendar = scope === "calendar";
  const reminders = scope === "reminders";
  const board = scope === "kanban" || scope === "matrix" ? scope : undefined;
  const target = params.get("target");
  const selectedTaskId = params.get("task");
  const saved = savedViews.find(({ id }) => "custom:" + id === scope);
  const explicitScope = taskScopes.find(({ id }) => id === scope);
  const filter = saved?.scope ?? explicitScope?.id ?? "all";
  const noteOptions = (inventory?.notes ?? []).map((note) => ({
    link: { kind: "note" as const, id: note.noteId },
    title: titles.get(note.noteId) ?? "Loading note title…",
    href: noteHref(note.noteId),
  }));
  const countdownLinks: CountdownLinkOption[] = [
    ...noteOptions,
    ...tasks.map(({ id, title }) => ({
      link: { kind: "task" as const, id },
      title,
      href:
        "/tasks?" +
        new URLSearchParams({ workspace: workspace ?? "", task: id }),
    })),
  ];
  const options: LinkOption[] = [
    ...noteOptions,
    ...collections
      .filter(({ id }) => permitted.has(id))
      .map(({ id, name }) => ({
        link: { kind: "folder" as const, id },
        title: name,
        href:
          "/notes?" +
          new URLSearchParams({
            workspace: workspace ?? "",
            collection: "container:" + id,
          }),
      })),
    ...projects.map(({ id, name }) => ({
      link: { kind: "project" as const, id },
      title: name,
      href:
        "/tasks?" +
        new URLSearchParams({
          workspace: workspace ?? "",
          target: "project:" + id,
        }),
    })),
    ...countdowns.map(({ id, name }) => ({
      link: { kind: "countdown" as const, id },
      title: name,
      href:
        "/tasks?" +
        new URLSearchParams({
          workspace: workspace ?? "",
          target: "countdown:" + id,
        }),
    })),
  ];

  const selectedTarget = options.find(
    ({ link }) => link.kind + ":" + link.id === target,
  );
  const project = projects.find(({ id }) => target === "project:" + id);
  const countdown = countdowns.find(({ id }) => target === "countdown:" + id);
  const matchesFilters = (task: TaskRecord) =>
    (!selectedTaskId || task.id === selectedTaskId) &&
    (!saved?.status || task.status === saved.status) &&
    (!saved?.priority || task.priority === saved.priority) &&
    (!saved?.projectId ||
      task.links.some(
        ({ kind, id }) => kind === "project" && id === saved.projectId,
      )) &&
    (!target || task.links.some(({ kind, id }) => target === kind + ":" + id));
  const visible = tasks
    .filter(
      (task) =>
        matchesFilters(task) &&
        (reminders
          ? task.status !== "completed" &&
            !!task.reminder &&
            task.reminder.at <= now
          : matchesTask(task, filter, now, zone)),
    )
    .sort((a, b) => {
      const day = (task: TaskRecord) =>
        task.due?.kind === "date"
          ? task.due.date
          : task.due?.kind === "time"
            ? new Date(task.due.at).toISOString()
            : (task.deadline ?? "9999");
      return (
        day(a).localeCompare(day(b)) ||
        b.createdAt - a.createdAt ||
        a.title.localeCompare(b.title)
      );
    });
  const past =
    filter === "completed" && !reminders
      ? items
          .filter(
            (item): item is TaskCompletion =>
              item.kind === "task-completion" && item.recurring,
          )
          .flatMap((event) => {
            const task = tasks.find(({ id }) => id === event.taskId);
            return task && matchesFilters({ ...task, status: "completed" })
              ? [{ task, event }]
              : [];
          })
          .sort((a, b) => b.event.completedAt - a.event.completedAt)
      : [];

  function navigate(next: {
    view?: string;
    target?: string;
    workspace?: WorkspaceId;
  }) {
    const actual = next.workspace ?? workspace;
    setParams({
      ...(actual && { workspace: actual }),
      ...(next.view && { view: next.view }),
      ...(next.target && { target: next.target }),
    });
    setEdit(undefined);
    setActionError("");
    setMessage("");
  }

  async function move(task: TaskRecord, fields: TaskFields) {
    if (!workspace || saving) return;
    setSaving(task.id);
    setActionError("");
    setMessage("");
    try {
      const reopen =
        task.status === "completed" && fields.status !== "completed";
      await getLocalNotes().storage.saveTask(workspace, fields, task);
      setMessage(
        reopen
          ? "Task reopened."
          : fields.status === "completed" && task.status !== "completed"
            ? task.repeat
              ? "Occurrence completed. The next occurrence is scheduled."
              : "Task completed."
            : "Task updated.",
      );
    } catch (reason) {
      setActionError(failure(reason));
    } finally {
      setSaving(undefined);
    }
  }

  return (
    <>
      <header className="page-heading local-notes-heading">
        <div>
          <h1>Tasks</h1>
          <p>Plan work and deadlines in your local workspace.</p>
        </div>
        {workspace && (
          <Button className="primary" onClick={() => setEdit({})}>
            New task
          </Button>
        )}
      </header>
      {error && (
        <div role="alert">
          <p>{error}</p>
          <Button className="secondary" onClick={() => setAttempt(attempt + 1)}>
            Retry loading tasks
          </Button>
        </div>
      )}
      {!inventory && !error && <p role="status">Opening task workspace…</p>}
      {inventory && !workspace && <p>No unlocked workspaces are available.</p>}
      {workspace && inventory && (
        <>
          <div className="task-workspace-actions">
            <label>
              Task workspace
              <select
                className="input"
                value={workspace}
                onChange={(event) => {
                  const id = event.target.value as WorkspaceId;
                  rememberWorkspace(id);
                  navigate({ workspace: id });
                }}
              >
                {inventory.workspaces.map(({ id, name }) => (
                  <option key={id} value={id}>
                    {name || "Personal workspace"}
                  </option>
                ))}
              </select>
            </label>
            <SavedTaskView
              key={workspace + ":" + (saved?.id ?? "new")}
              workspace={workspace}
              view={saved}
              projects={projects}
              open={(id) => navigate({ view: id && "custom:" + id })}
            />
          </div>
          <nav className="task-navigation" aria-label="Task views">
            {taskScopes.map(({ id, name }) => (
              <Button
                key={id}
                aria-pressed={scope === id && !target}
                className="secondary"
                onClick={() => navigate({ view: id })}
              >
                {name}
              </Button>
            ))}
            <Button
              aria-pressed={calendar}
              className="secondary"
              onClick={() => navigate({ view: "calendar" })}
            >
              Calendar
            </Button>
            <Button
              aria-pressed={reminders}
              className="secondary"
              onClick={() => navigate({ view: "reminders" })}
            >
              Reminders
            </Button>
            <Button
              aria-pressed={board === "kanban"}
              className="secondary"
              onClick={() =>
                navigate({ view: "kanban", target: target ?? undefined })
              }
            >
              Kanban
            </Button>
            <Button
              aria-pressed={board === "matrix"}
              className="secondary"
              onClick={() =>
                navigate({ view: "matrix", target: target ?? undefined })
              }
            >
              Eisenhower matrix
            </Button>
            {savedViews.map(({ id, name }) => (
              <Button
                key={id}
                aria-pressed={saved?.id === id}
                className="secondary"
                onClick={() => navigate({ view: "custom:" + id })}
              >
                {name}
              </Button>
            ))}
          </nav>
          <TaskCollections
            key={workspace}
            workspace={workspace}
            projects={projects}
            countdowns={countdowns}
            countdownLinks={countdownLinks}
            expanded={scope === "countdowns" ? true : undefined}
            zone={zone}
            now={now}
            open={(target) => navigate({ target })}
          />
          {project && (
            <p>
              <Link to={planHref(workspace, project)}>
                Open project plan · {project.name}
              </Link>
            </p>
          )}
          {countdown && (
            <CountdownDetails
              key={workspace + ":" + countdown.id}
              countdown={countdown}
              workspace={workspace}
              now={now}
              zone={zone}
              options={countdownLinks}
              deleted={() => navigate({})}
            />
          )}
          {target?.startsWith("countdown:") && !countdown && (
            <p role="status">This countdown is unavailable.</p>
          )}
          {selectedTaskId && !tasks.some(({ id }) => id === selectedTaskId) && (
            <p role="status">This task is unavailable.</p>
          )}
          {message && <p role="status">{message}</p>}
          {actionError && <p role="alert">{actionError}</p>}
          {learning.cards.length > 0 && (
            <p>
              <Link to={"/learning?workspace=" + workspace}>
                Flashcard reviews ·{" "}
                {dailyQueue(learning, now, zone).queue.length} available
              </Link>
              {Number.isFinite(nextReview) &&
                " · Next scheduled review " +
                  new Date(nextReview).toLocaleString()}
            </p>
          )}
          {calendar ? (
            <TaskCalendar
              learning={learning}
              workspace={workspace}
              tasks={tasks}
              now={now}
              zone={zone}
              edit={(task) => setEdit({ task })}
            />
          ) : board ? (
            <TaskBoard
              view={board}
              tasks={visible}
              saving={Boolean(saving)}
              edit={(task) => setEdit({ task })}
              move={(task, fields) => void move(task, fields)}
            />
          ) : (
            <section className="card" aria-label="Task list">
              <h2>
                {selectedTarget?.title ??
                  saved?.name ??
                  (reminders
                    ? "Due reminders"
                    : (explicitScope?.name ?? "All tasks"))}
              </h2>
              {reminders && (
                <div className="task-reminder-controls">
                  <p>
                    In-app reminders update while the app is open. Browser
                    notifications need permission and an open, visible app.
                  </p>
                  <p>
                    {permission === "unsupported"
                      ? "Browser notifications are unavailable here."
                      : permission === "denied"
                        ? "Browser notification permission is blocked."
                        : notifying
                          ? "Browser notifications enabled."
                          : "Browser notifications are off."}
                  </p>
                  {permission &&
                    permission !== "unsupported" &&
                    permission !== "denied" && (
                      <Button
                        className="secondary"
                        onClick={async () => {
                          try {
                            if (notifying) taskNotifications.disable();
                            else await taskNotifications.requestPermission();
                            setPermission(await taskNotifications.permission());
                            setNotifying(taskNotifications.enabled());
                            window.dispatchEvent(
                              new Event("task-notification-preference"),
                            );
                          } catch (reason) {
                            setActionError(failure(reason));
                          }
                        }}
                      >
                        {notifying
                          ? "Turn off browser notifications"
                          : "Enable browser notifications"}
                      </Button>
                    )}
                </div>
              )}
              {!visible.length && !past.length && <p>No tasks in this view.</p>}
              <ul className="task-list">
                {visible.map((task) => {
                  const parent = tasks.find(({ id }) => id === task.parentId);
                  return (
                    <li
                      key={task.id}
                      className="task-row"
                      data-task-id={task.id}
                    >
                      <div className="task-row-heading">
                        <strong>{task.title}</strong>
                        <span>
                          {taskStatusLabels[task.status]} ·{" "}
                          {taskPriorityLabels[task.priority]} priority
                        </span>
                      </div>
                      {parent && <p>Subtask of {parent.title}</p>}
                      {task.due && (
                        <p>
                          {task.due.kind === "date"
                            ? "Due " + task.due.date
                            : "Scheduled " + displayMoment(task.due, zone)}
                        </p>
                      )}
                      {task.deadline && <p>Deadline {task.deadline}</p>}
                      {task.reminder && (
                        <p>Reminder {displayMoment(task.reminder, zone)}</p>
                      )}
                      {task.repeat && (
                        <p>
                          Repeats every {task.repeat.interval}{" "}
                          {task.repeat.unit}
                          {task.repeat.interval === 1 ? "" : "s"}
                        </p>
                      )}
                      {task.links.length > 0 && (
                        <ul
                          aria-label="Linked workspace items"
                          className="task-links"
                        >
                          {task.links.map((link) => {
                            const entry = options.find(
                              (option) =>
                                option.link.kind === link.kind &&
                                option.link.id === link.id,
                            );
                            return (
                              <li key={link.kind + ":" + link.id}>
                                {entry ? (
                                  <Link to={entry.href}>
                                    {linkLabels[link.kind]} · {entry.title}
                                  </Link>
                                ) : (
                                  "Unavailable " + link.kind
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      <div className="actions">
                        <Button
                          className="secondary"
                          disabled={Boolean(saving)}
                          onClick={() =>
                            void move(task, {
                              ...task,
                              status:
                                task.status === "completed"
                                  ? "todo"
                                  : "completed",
                            })
                          }
                        >
                          {task.status === "completed" ? "Reopen" : "Complete"}
                        </Button>
                        <Button
                          className="secondary"
                          onClick={() => setEdit({ task })}
                        >
                          Edit task
                        </Button>
                        <Button
                          className="secondary"
                          onClick={() => setEdit({ parent: task.id })}
                        >
                          Add subtask
                        </Button>
                      </div>
                    </li>
                  );
                })}
                {past.map(({ task, event }) => (
                  <li key={event.id} className="task-row">
                    <strong>{task.title}</strong>
                    <p>
                      Occurrence {event.occurrence} completed{" "}
                      {new Date(event.completedAt).toLocaleString()}
                    </p>
                    <Button
                      className="secondary"
                      onClick={() => setEdit({ task })}
                    >
                      Open current task
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {edit && (
            <TaskEditor
              key={edit.task?.id ?? edit.parent ?? "new"}
              task={edit.task}
              parent={edit.parent}
              initialLink={project && { kind: "project", id: project.id }}
              tasks={tasks}
              options={options}
              zone={zone}
              close={() => setEdit(undefined)}
              save={async (fields: TaskFields) => {
                await getLocalNotes().storage.saveTask(
                  workspace,
                  fields,
                  edit.task,
                );
                setMessage("Task saved.");
              }}
              remove={async () => {
                if (!edit.task) return;
                await getLocalNotes().storage.deleteTask(
                  workspace,
                  edit.task.id,
                  edit.task.revision,
                );
                setMessage("Task deleted.");
              }}
            />
          )}
        </>
      )}
    </>
  );
}
