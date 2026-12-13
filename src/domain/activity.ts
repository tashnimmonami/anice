import { dayAt, plainDate } from "./tasks";
import type { TaskCompletion, TaskRecord } from "./tasks";
import type { TimerSession } from "./timing";
import type { WorkspaceId } from "./workspace";

export const activityCategories = {
  study: "Study time",
  focus: "Completed focus sessions",
  notes: "Notes written or updated",
  tasks: "Tasks completed",
  flashcards: "Flashcards reviewed",
  habits: "Habits completed",
  milestones: "Milestones completed",
  custom: "Custom activities",
} as const;

export const manualActivityCategories = [
  "study",
  "flashcards",
  "habits",
  "custom",
] as const;
export type ActivityCategory = keyof typeof activityCategories;
export type ManualActivityCategory = (typeof manualActivityCategories)[number];
export type ActivityFilter = ActivityCategory | "all";

export interface ActivityEvent {
  id: string;
  category: ActivityCategory;
  source:
    "review" | "focus" | "note" | "task" | "manual" | "habit" | "milestone";
  reference?: string;
  workspaceId?: WorkspaceId;
  at: number;
  zone: string;
  day: string;
  /** Milliseconds for study and focus. Count for other categories. */
  quantity: number;
  label?: string;
  excluded?: boolean;
  revision: number;
}

export interface ActivityArchive {
  zone: string;
  events: ActivityEvent[];
}

export interface ManualActivity {
  category: ManualActivityCategory;
  at: number;
  quantity: number;
  label: string;
}

export interface FocusActivityCorrection {
  at: number;
  quantity: number;
  excluded: boolean;
}

export type ActivityRef = Pick<ActivityEvent, "id" | "revision">;

export function activityDay(at: number, zone: string) {
  return dayAt(at, zone).toString();
}

export function focusActivity(
  session: TimerSession,
  zone: string,
): ActivityEvent | undefined {
  if (
    session.kind !== "focus" ||
    session.outcome !== "completed" ||
    session.elapsedMs <= 0
  )
    return undefined;
  return {
    id: "focus:" + session.id,
    source: "focus",
    category: "focus",
    reference: session.id,
    at: session.endedAt,
    zone,
    day: activityDay(session.endedAt, zone),
    quantity: session.elapsedMs,
    revision: 1,
  };
}

export const taskActivityKey = (workspace: WorkspaceId, id: string) =>
  workspace + "/" + id;
export const taskActivityId = (
  workspace: WorkspaceId,
  id: string,
  occurrence: number,
) => "task:" + taskActivityKey(workspace, id) + ":" + occurrence;

export function taskActivity(
  workspace: WorkspaceId,
  event: TaskCompletion,
  zone: string,
): ActivityEvent {
  return {
    id: taskActivityId(workspace, event.taskId, event.occurrence),
    source: "task",
    category: "tasks",
    workspaceId: workspace,
    reference: taskActivityKey(workspace, event.taskId),
    at: event.completedAt,
    zone,
    day: activityDay(event.completedAt, zone),
    quantity: 1,
    revision: 1,
  };
}

export function retainsTaskActivity(task: TaskRecord, event: TaskCompletion) {
  return (
    event.recurring ||
    (task.status === "completed" && task.occurrence === event.occurrence)
  );
}

export function checkActivityAmount(
  category: ActivityCategory,
  at: number,
  quantity: number,
) {
  const duration = category === "study" || category === "focus";
  if (!Number.isSafeInteger(at) || at < 0 || at > 253402300799999)
    throw new Error("Enter a valid activity time.");
  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > (duration ? 86_400_000 : 10_000)
  )
    throw new Error(
      duration
        ? "Enter a duration up to 24 hours."
        : "Enter a whole count from 1 to 10,000.",
    );
}

export function activityQuantity(event: ActivityEvent, filter: ActivityFilter) {
  if (event.excluded || (filter !== "all" && event.category !== filter))
    return 0;
  if (filter === "all" || filter === "focus") return 1;
  return event.quantity;
}

export function formatActivityQuantity(
  quantity: number,
  filter: ActivityFilter,
) {
  if (filter === "study")
    return (
      new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(
        quantity / 60_000,
      ) + " min"
    );
  const unit = {
    all: "entry",
    focus: "session",
    notes: "note",
    tasks: "task",
    flashcards: "review",
    habits: "completion",
    milestones: "milestone",
    custom: "unit",
  }[filter];
  return (
    quantity +
    " " +
    (quantity === 1 ? unit : unit === "entry" ? "entries" : unit + "s")
  );
}

export function activityStreaks(days: readonly string[], today: string) {
  const past = [...new Set(days.filter((day) => day <= today))].sort();
  let longest = 0;
  let run = 0;
  let previous = "";
  for (const day of past) {
    run =
      previous && plainDate(previous).add({ days: 1 }).toString() === day
        ? run + 1
        : 1;
    longest = Math.max(run, longest);
    previous = day;
  }
  const yesterday = plainDate(today).subtract({ days: 1 }).toString();
  return {
    longest,
    current: previous === today || previous === yesterday ? run : 0,
  };
}
