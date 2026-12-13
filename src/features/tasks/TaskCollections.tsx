import { useState } from "react";
import type {
  TaskPriority,
  TaskProject,
  TaskStatus,
  TaskView,
  TaskViewScope,
} from "../../domain/tasks";
import {
  taskPriorities,
  taskPriorityLabels,
  taskStatuses,
  taskStatusLabels,
} from "../../domain/tasks";
import { countdownStatus, type Countdown } from "../../domain/countdowns";
import {
  CountdownFormFields,
  readCountdownForm,
  type CountdownLinkOption,
} from "./CountdownControls";
import type { WorkspaceId } from "../../domain/workspace";
import { Button, Dialog, Input } from "../../ui/Primitives";
import { getLocalNotes } from "../local-notes/localNotes";

export const taskScopes: { id: TaskViewScope; name: string }[] = [
  { id: "all", name: "All tasks" },
  { id: "today", name: "Today" },
  { id: "upcoming", name: "Upcoming" },
  { id: "overdue", name: "Overdue" },
  { id: "completed", name: "Completed" },
];

export function SavedTaskView({
  workspace,
  view,
  projects,
  open,
}: {
  workspace: WorkspaceId;
  view?: TaskView;
  projects: readonly TaskProject[];
  open(id?: string): void;
}) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const storage = getLocalNotes().storage;
  async function run(action: () => Promise<void>) {
    setWorking(true);
    setError("");
    try {
      await action();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The view could not be saved.",
      );
    } finally {
      setWorking(false);
    }
  }
  return (
    <Dialog
      title={view ? "Edit saved task view" : "New saved task view"}
      trigger={view ? "Edit view" : "Save custom view"}
      triggerClassName="secondary"
    >
      {(close) => (
        <form
          className="organization-form"
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const value = (key: string) => String(fields.get(key) ?? "").trim();
            const item = {
              kind: "task-view" as const,
              name: value("name"),
              scope: (value("scope") || undefined) as TaskViewScope | undefined,
              status: (value("status") || undefined) as TaskStatus | undefined,
              priority: (value("priority") || undefined) as
                TaskPriority | undefined,
              projectId: value("project") || undefined,
            };
            void run(async () => {
              if (!item.name) throw new Error("Enter a view name.");
              if (view) {
                await storage.writeItem(workspace, { ...item, id: view.id });
                close();
              } else {
                const created = await storage.createItem(workspace, item);
                close();
                open(created.id);
              }
            });
          }}
        >
          <label>
            View name
            <Input
              name="name"
              required
              maxLength={80}
              defaultValue={view?.name}
            />
          </label>
          <label>
            Schedule filter
            <select
              className="input"
              name="scope"
              defaultValue={view?.scope ?? "all"}
            >
              {taskScopes.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status filter
            <select
              className="input"
              name="status"
              defaultValue={view?.status ?? ""}
            >
              <option value="">Any status</option>
              {taskStatuses.map((status) => (
                <option key={status} value={status}>
                  {taskStatusLabels[status]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Priority filter
            <select
              className="input"
              name="priority"
              defaultValue={view?.priority ?? ""}
            >
              <option value="">Any priority</option>
              {taskPriorities.map((priority) => (
                <option key={priority} value={priority}>
                  {taskPriorityLabels[priority]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Project filter
            <select
              className="input"
              name="project"
              defaultValue={view?.projectId ?? ""}
            >
              <option value="">Any project</option>
              {projects.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {error && <p role="alert">{error}</p>}
          {confirm && view ? (
            <div className="actions">
              <Button
                className="danger"
                disabled={working}
                onClick={() =>
                  void run(async () => {
                    await storage.deleteItem(workspace, view);
                    close();
                    open();
                  })
                }
              >
                Confirm delete view
              </Button>
              <Button className="secondary" onClick={() => setConfirm(false)}>
                Keep view
              </Button>
            </div>
          ) : (
            <div className="actions">
              <Button className="primary" type="submit" disabled={working}>
                Save view
              </Button>
              {view && (
                <Button
                  className="secondary"
                  disabled={working}
                  onClick={() => setConfirm(true)}
                >
                  Delete view
                </Button>
              )}
            </div>
          )}
        </form>
      )}
    </Dialog>
  );
}

export function TaskCollections({
  workspace,
  projects,
  countdowns,
  countdownLinks,
  expanded,
  zone,
  now,
  open,
}: {
  workspace: WorkspaceId;
  projects: readonly TaskProject[];
  countdowns: readonly Countdown[];
  countdownLinks: readonly CountdownLinkOption[];
  expanded?: boolean;
  zone: string;
  now: number;
  open(target: string): void;
}) {
  const [kind, setKind] = useState<"project" | "countdown">("project");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  return (
    <details className="card task-collections" open={expanded}>
      <summary>Projects and countdowns</summary>
      {projects.length > 0 && (
        <ul aria-label="Projects">
          {projects.map(({ id, name }) => (
            <li key={id}>
              <Button
                className="secondary"
                onClick={() => open("project:" + id)}
              >
                {name}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {countdowns.some(({ archived }) => !archived) ? (
        <ul aria-label="Active countdowns">
          {countdowns
            .filter(({ archived }) => !archived)
            .map((countdown) => (
              <li key={countdown.id}>
                <Button
                  className="secondary"
                  onClick={() => open("countdown:" + countdown.id)}
                >
                  {countdown.name}
                </Button>{" "}
                {countdown.pinned && <span>Pinned · </span>}
                {countdownStatus(countdown.target, countdown.completed, now)}
              </li>
            ))}
        </ul>
      ) : (
        <p>No active countdowns.</p>
      )}
      {countdowns.some(({ archived }) => archived) && (
        <details>
          <summary>Archived countdowns</summary>
          <ul aria-label="Archived countdowns">
            {countdowns
              .filter(({ archived }) => archived)
              .map(({ id, name }) => (
                <li key={id}>
                  <Button
                    className="secondary"
                    onClick={() => open("countdown:" + id)}
                  >
                    {name}
                  </Button>
                </li>
              ))}
          </ul>
        </details>
      )}
      <form
        className="organization-form"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const fields = new FormData(form);
          setWorking(true);
          setError("");
          const create = async () => {
            const { storage } = getLocalNotes();
            if (kind === "project") {
              const name = String(fields.get("name") ?? "").trim();
              if (!name) throw new Error("Enter a project name.");
              await storage.createItem(workspace, { kind, name });
            } else {
              await storage.saveCountdown(workspace, readCountdownForm(fields));
            }
            form.reset();
            setKind("project");
          };
          void create()
            .catch((reason: unknown) => {
              setError(
                reason instanceof Error
                  ? reason.message
                  : "The linked item could not be created.",
              );
            })
            .finally(() => setWorking(false));
        }}
      >
        <label>
          Item type
          <select
            className="input"
            value={kind}
            onChange={(event) =>
              setKind(
                event.target.value === "countdown" ? "countdown" : "project",
              )
            }
          >
            <option value="project">Project</option>
            <option value="countdown">Countdown</option>
          </select>
        </label>
        {kind === "project" ? (
          <label>
            Item name
            <Input name="name" required maxLength={100} />
          </label>
        ) : (
          <CountdownFormFields zone={zone} options={countdownLinks} />
        )}
        <Button className="secondary" type="submit" disabled={working}>
          {kind === "project" ? "Create project" : "Create countdown"}
        </Button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}
