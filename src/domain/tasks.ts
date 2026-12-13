import { Temporal } from "@js-temporal/polyfill";
import type { TaskId, WorkspaceId } from "./workspace";

export const taskStatuses = [
  "todo",
  "in-progress",
  "blocked",
  "completed",
] as const;
export const taskPriorities = ["low", "normal", "high", "urgent"] as const;
export const taskFrequencies = ["day", "week", "month"] as const;
export const taskLinkKinds = [
  "note",
  "folder",
  "project",
  "countdown",
] as const;
export type TaskStatus = (typeof taskStatuses)[number];
export type TaskPriority = (typeof taskPriorities)[number];
export type TaskFrequency = (typeof taskFrequencies)[number];
export type TaskLink = { kind: (typeof taskLinkKinds)[number]; id: string };
export type TaskViewScope =
  "all" | "today" | "upcoming" | "overdue" | "completed";

export const taskStatusLabels: Record<TaskStatus, string> = {
  todo: "To do",
  "in-progress": "In progress",
  blocked: "Blocked",
  completed: "Completed",
};
export const taskPriorityLabels: Record<TaskPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

export interface TaskMoment {
  local: string;
  zone: string;
  at: number;
}

export type TaskDue =
  { kind: "date"; date: string } | ({ kind: "time" } & TaskMoment);

export const taskQuadrants = ["do", "schedule", "delegate", "defer"] as const;
export type TaskQuadrant = (typeof taskQuadrants)[number];
export const quadrantLabels: Record<TaskQuadrant, string> = {
  do: "Do · urgent and important",
  schedule: "Schedule · important, less urgent",
  delegate: "Delegate · urgent, less important",
  defer: "Defer · less urgent and less important",
};

export interface TaskFields {
  quadrant?: TaskQuadrant;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  parentId?: TaskId;
  due?: TaskDue;
  deadline?: string;
  reminder?: TaskMoment;
  repeat?: { unit: TaskFrequency; interval: number };
  links: TaskLink[];
}

export interface TaskRecord extends TaskFields {
  kind: "task";
  id: TaskId;
  createdAt: number;
  revision: number;
  occurrence: number;
  completedAt?: number;
  anchors?: { due?: number; deadline?: number; reminder?: number };
}

export interface LegacyTask {
  kind: "task";
  id: TaskId;
  title: string;
  completed: boolean;
}

export interface TaskCompletion {
  kind: "task-completion";
  id: string;
  taskId: TaskId;
  occurrence: number;
  completedAt: number;
  previousStatus: Exclude<TaskStatus, "completed">;
  source: "status";
  due?: TaskDue;
  deadline?: string;
  recurring: boolean;
}

export interface TaskView {
  kind: "task-view";
  id: string;
  name: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  scope?: TaskViewScope;
  projectId?: string;
}

export interface TaskProject {
  kind: "project";
  id: string;
  name: string;
}

// A future team adapter must resolve membership and authorize this command.
export interface TaskAssignment {
  workspaceId: WorkspaceId;
  taskId: TaskId;
  memberIds: readonly string[];
  expectedRevision: number;
}
export interface TaskAssignmentPort {
  assign(command: TaskAssignment): Promise<void>;
}

export function normalizeTask(task: TaskRecord | LegacyTask): TaskRecord {
  if ("status" in task) return task;
  return {
    kind: "task",
    id: task.id,
    title: task.title,
    status: task.completed ? "completed" : "todo",
    priority: "normal",
    links: [],
    createdAt: 0,
    revision: 0,
    occurrence: 1,
  };
}

export function localZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function dayAt(now: number, zone: string) {
  return Temporal.Instant.fromEpochMilliseconds(now)
    .toZonedDateTimeISO(zone)
    .toPlainDate();
}

export function plainDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new Error("Enter a valid calendar date.");
  return Temporal.PlainDate.from(value);
}

export function taskMoment(
  local: string,
  zone: string,
  recurrence = false,
): TaskMoment {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local))
    throw new Error("Enter a date and time.");
  try {
    const plain = Temporal.PlainDateTime.from(local);
    const zoned = plain.toZonedDateTime(zone);
    if (!recurrence && !zoned.toPlainDateTime().equals(plain))
      throw new Error(
        "This time does not exist in the selected zone. Choose another time.",
      );
    return { local, zone, at: zoned.epochMilliseconds };
  } catch (error) {
    if (error instanceof RangeError)
      throw new Error("Enter a valid date, time, and time zone.", {
        cause: error,
      });
    throw error;
  }
}

export function displayMoment(moment: TaskMoment, viewerZone: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: viewerZone,
  }).format(moment.at);
}

export function dueDay(due: TaskDue, zone: string) {
  return due.kind === "date" ? due.date : dayAt(due.at, zone).toString();
}

export function matchesTask(
  task: TaskRecord,
  scope: TaskViewScope,
  now: number,
  zone: string,
) {
  if (scope === "all") return true;
  if (scope === "completed") return task.status === "completed";
  if (task.status === "completed") return false;
  const today = dayAt(now, zone).toString();
  const due = task.due && dueDay(task.due, zone);
  if (scope === "today") return due === today || task.deadline === today;
  const overdue =
    (task.due?.kind === "time" ? task.due.at < now : !!due && due < today) ||
    (!!task.deadline && task.deadline < today);
  if (scope === "overdue") return overdue;
  return (
    !overdue &&
    ((!!due && due > today) || (!!task.deadline && task.deadline > today))
  );
}

function nextDate(
  value: string,
  repeat: NonNullable<TaskFields["repeat"]>,
  anchor?: number,
) {
  const date = plainDate(value);
  if (repeat.unit === "day")
    return date.add({ days: repeat.interval }).toString();
  if (repeat.unit === "week")
    return date.add({ weeks: repeat.interval }).toString();
  const month = date.with({ day: 1 }).add({ months: repeat.interval });
  return month
    .with({ day: Math.min(anchor ?? date.day, month.daysInMonth) })
    .toString();
}

function nextMoment(
  moment: TaskMoment,
  repeat: NonNullable<TaskFields["repeat"]>,
  anchor?: number,
) {
  const next = nextDate(moment.local.slice(0, 10), repeat, anchor);
  return taskMoment(next + moment.local.slice(10), moment.zone, true);
}

export function anchorsFor(fields: TaskFields, prior: TaskRecord | undefined) {
  if (!fields.repeat) return undefined;
  const due = fields.due?.kind === "time" ? fields.due.local : fields.due?.date;
  const priorDue =
    prior?.due?.kind === "time" ? prior.due.local : prior?.due?.date;
  const anchor = (value?: string) =>
    value ? Number(value.slice(8, 10)) : undefined;
  return {
    due: due === priorDue ? (prior?.anchors?.due ?? anchor(due)) : anchor(due),
    deadline:
      fields.deadline === prior?.deadline
        ? (prior?.anchors?.deadline ?? anchor(fields.deadline))
        : anchor(fields.deadline),
    reminder:
      fields.reminder?.local === prior?.reminder?.local
        ? (prior?.anchors?.reminder ?? anchor(fields.reminder?.local))
        : anchor(fields.reminder?.local),
  };
}

export function nextOccurrence(task: TaskRecord) {
  const repeat = task.repeat;
  if (!repeat) throw new Error("This task has no recurrence rule.");
  const due =
    task.due?.kind === "date"
      ? {
          kind: "date" as const,
          date: nextDate(task.due.date, repeat, task.anchors?.due),
        }
      : task.due && {
          kind: "time" as const,
          ...nextMoment(task.due, repeat, task.anchors?.due),
        };
  return {
    ...task,
    status: "todo" as const,
    occurrence: task.occurrence + 1,
    completedAt: undefined,
    due,
    deadline:
      task.deadline && nextDate(task.deadline, repeat, task.anchors?.deadline),
    reminder:
      task.reminder &&
      nextMoment(task.reminder, repeat, task.anchors?.reminder),
  };
}

export function checkTaskFields(fields: TaskFields, checkInstant = true) {
  if (!fields.title.trim() || fields.title.length > 200)
    throw new Error("Enter a task title of up to 200 characters.");
  if (
    !taskStatuses.includes(fields.status) ||
    !taskPriorities.includes(fields.priority) ||
    (fields.quadrant !== undefined && !taskQuadrants.includes(fields.quadrant))
  )
    throw new Error("Choose a valid status and priority.");
  if (fields.due?.kind === "date") plainDate(fields.due.date);
  if (fields.deadline) plainDate(fields.deadline);
  for (const moment of [
    fields.reminder,
    fields.due?.kind === "time" ? fields.due : undefined,
  ]) {
    if (
      moment &&
      taskMoment(moment.local, moment.zone, true).at !== moment.at &&
      checkInstant
    )
      throw new Error("The scheduled time and time zone disagree.");
  }
  if (fields.repeat) {
    if (
      !taskFrequencies.includes(fields.repeat.unit) ||
      !Number.isInteger(fields.repeat.interval) ||
      fields.repeat.interval < 1 ||
      fields.repeat.interval > 365 ||
      (!fields.due && !fields.deadline)
    )
      throw new Error(
        "Repeating tasks need a due date or deadline and an interval from 1 to 365.",
      );
  }
}
