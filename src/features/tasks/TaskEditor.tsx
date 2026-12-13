import { useEffect, useRef, useState } from "react";
import type { TaskId } from "../../domain/workspace";
import {
  taskMoment,
  taskPriorityLabels,
  taskPriorities,
  taskStatusLabels,
  taskStatuses,
  type TaskDue,
  type TaskFields,
  type TaskFrequency,
  type TaskLink,
  type TaskMoment,
  type TaskPriority,
  type TaskRecord,
  type TaskStatus,
} from "../../domain/tasks";
import { Button, Input } from "../../ui/Primitives";

export interface LinkOption {
  link: TaskLink;
  title: string;
  href: string;
}
export const linkLabels: Record<TaskLink["kind"], string> = {
  note: "Note",
  folder: "Folder",
  project: "Project",
  countdown: "Countdown",
};

export function TaskEditor({
  task,
  parent,
  initialLink,
  tasks,
  options,
  zone,
  close,
  save,
  remove,
}: {
  task?: TaskRecord;
  parent?: TaskId;
  initialLink?: TaskLink;
  tasks: readonly TaskRecord[];
  options: readonly LinkOption[];
  zone: string;
  close(): void;
  save(fields: TaskFields): Promise<void>;
  remove(): Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState(task?.due?.kind ?? "none");
  const [links, setLinks] = useState(
    task?.links ?? (initialLink ? [initialLink] : []),
  );
  const [working, setWorking] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const selectedZone =
    task?.due?.kind === "time" ? task.due.zone : (task?.reminder?.zone ?? zone);
  const children = new Set<TaskId>();
  if (task) children.add(task.id);
  for (const id of children) {
    tasks.forEach((item) => {
      if (item.parentId === id) children.add(item.id);
    });
  }

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function run(action: () => Promise<void>) {
    setWorking(true);
    setError("");
    try {
      await action();
      dialog.current?.close();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The task could not be saved.",
      );
      setWorking(false);
    }
  }

  function submit(form: FormData) {
    const value = (field: string) => String(form.get(field) ?? "").trim();
    const timeZone = value("zone") || zone;
    const exact = (name: string, existing?: TaskMoment) => {
      const local = value(name);
      if (!local) return undefined;
      return existing?.local === local && existing.zone === timeZone
        ? existing
        : taskMoment(local, timeZone);
    };
    const dueTime =
      type === "time" &&
      exact("dueTime", task?.due?.kind === "time" ? task.due : undefined);
    const due: TaskDue | undefined =
      type === "date" && value("dueDate")
        ? { kind: "date", date: value("dueDate") }
        : dueTime
          ? { kind: "time", ...dueTime }
          : undefined;
    const unit = value("repeat");
    return save({
      title: value("title"),
      quadrant: task?.quadrant,
      status: value("status") as TaskStatus,
      priority: value("priority") as TaskPriority,
      parentId: (value("parent") || undefined) as TaskId | undefined,
      due,
      deadline: value("deadline") || undefined,
      reminder: exact("reminder", task?.reminder),
      repeat: unit
        ? { unit: unit as TaskFrequency, interval: Number(value("interval")) }
        : undefined,
      links,
    });
  }

  function toggle(link: TaskLink) {
    const same = (item: TaskLink) =>
      item.id === link.id && item.kind === link.kind;
    setLinks((current) =>
      current.some(same)
        ? current.filter((item) => !same(item))
        : [...current, link],
    );
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="task-editor-title"
      onClose={close}
      className="task-dialog"
    >
      <div className="dialog-heading">
        <h2 id="task-editor-title">
          {task ? "Edit task" : parent ? "New subtask" : "New task"}
        </h2>
        <Button
          className="secondary"
          disabled={working}
          onClick={() => dialog.current?.close()}
        >
          Close
        </Button>
      </div>
      <form
        className="organization-form"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void run(() => submit(data));
        }}
      >
        <label>
          Task title
          <Input
            name="title"
            required
            maxLength={200}
            defaultValue={task?.title}
          />
        </label>
        <div className="task-fields">
          <label>
            Status
            <select
              name="status"
              className="input"
              defaultValue={task?.status ?? "todo"}
            >
              {taskStatuses.map((value) => (
                <option key={value} value={value}>
                  {taskStatusLabels[value]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select
              name="priority"
              className="input"
              defaultValue={task?.priority ?? "normal"}
            >
              {taskPriorities.map((value) => (
                <option key={value} value={value}>
                  {taskPriorityLabels[value]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Parent task
            <select
              name="parent"
              className="input"
              defaultValue={parent ?? task?.parentId ?? ""}
            >
              <option value="">None</option>
              {tasks
                .filter(({ id }) => !children.has(id))
                .map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.title}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Due timing
            <select
              name="timing"
              className="input"
              value={type}
              onChange={(event) => setType(event.target.value as typeof type)}
            >
              <option value="none">None</option>
              <option value="date">Date only</option>
              <option value="time">Exact time</option>
            </select>
          </label>
          {type === "date" && (
            <label>
              Due date
              <Input
                name="dueDate"
                type="date"
                required
                defaultValue={
                  task?.due?.kind === "date" ? task.due.date : undefined
                }
              />
            </label>
          )}
          {type === "time" && (
            <label>
              Due date and time
              <Input
                name="dueTime"
                type="datetime-local"
                required
                defaultValue={
                  task?.due?.kind === "time" ? task.due.local : undefined
                }
              />
            </label>
          )}
          <label>
            Deadline date
            <Input name="deadline" type="date" defaultValue={task?.deadline} />
          </label>
          <label>
            Reminder date and time
            <Input
              name="reminder"
              type="datetime-local"
              defaultValue={task?.reminder?.local}
            />
          </label>
          <label>
            Time zone
            <Input
              name="zone"
              required
              defaultValue={selectedZone}
              spellCheck={false}
            />
          </label>
          <label>
            Repeat unit
            <select
              className="input"
              name="repeat"
              defaultValue={task?.repeat?.unit ?? ""}
            >
              <option value="">Never</option>
              <option value="day">Days</option>
              <option value="week">Weeks</option>
              <option value="month">Months</option>
            </select>
          </label>
          <label>
            Repeat every
            <Input
              name="interval"
              type="number"
              min={1}
              max={365}
              defaultValue={task?.repeat?.interval ?? 1}
            />
          </label>
        </div>
        {options.length > 0 && (
          <details>
            <summary>Link workspace items</summary>
            <fieldset className="task-link-options">
              <legend>Available items</legend>
              {options.map(({ link, title }) => (
                <label key={link.kind + ":" + link.id}>
                  <input
                    type="checkbox"
                    checked={links.some(
                      (item) => item.id === link.id && item.kind === link.kind,
                    )}
                    onChange={() => toggle(link)}
                  />
                  {linkLabels[link.kind]} · {title}
                </label>
              ))}
            </fieldset>
          </details>
        )}
        {error && <p role="alert">{error}</p>}
        {confirm ? (
          <>
            <p>Delete this task and its subtasks from this workspace?</p>
            <div className="actions">
              <Button
                className="danger"
                disabled={working}
                onClick={() => void run(remove)}
              >
                Confirm delete task
              </Button>
              <Button
                className="secondary"
                disabled={working}
                onClick={() => setConfirm(false)}
              >
                Keep task
              </Button>
            </div>
          </>
        ) : (
          <div className="actions">
            <Button className="primary" type="submit" disabled={working}>
              {working ? "Saving…" : "Save task"}
            </Button>
            {task && (
              <Button
                className="secondary"
                disabled={working}
                onClick={() => setConfirm(true)}
              >
                Delete task
              </Button>
            )}
          </div>
        )}
      </form>
    </dialog>
  );
}
