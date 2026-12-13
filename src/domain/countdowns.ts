import { dayAt, plainDate, taskMoment, type TaskMoment } from "./tasks";

export const countdownCategories = {
  exam: "Examination",
  assignment: "Assignment",
  interview: "Interview",
  birthday: "Birthday",
  project: "Project deadline",
  custom: "Custom event",
} as const;
export const countdownAccents = [
  "violet",
  "blue",
  "green",
  "amber",
  "rose",
] as const;

export type CountdownTarget =
  | { kind: "date"; date: string; zone: string }
  | ({ kind: "time" } & TaskMoment);
export type CountdownLink = { kind: "note" | "task"; id: string };

export interface CountdownFields {
  name: string;
  category: keyof typeof countdownCategories;
  target: CountdownTarget;
  accent: (typeof countdownAccents)[number];
  linkedItem?: CountdownLink;
  exam?: { subject: string; revisionPlan?: CountdownLink };
  pinned: boolean;
  archived: boolean;
  completed: boolean;
  hideTitle: boolean;
}

export interface Countdown extends CountdownFields {
  kind: "countdown";
  id: string;
  revision: number;
}

export interface LegacyCountdown {
  kind: "countdown";
  id: string;
  name: string;
  target: TaskMoment;
}

export type CountdownRecord = Countdown | LegacyCountdown;
export type CountdownRef = Pick<Countdown, "id" | "revision">;

export function normalizeCountdown(record: CountdownRecord): Countdown {
  if ("revision" in record) return record;
  return {
    ...record,
    revision: 0,
    category: "custom",
    target: { kind: "time", ...record.target },
    accent: "violet",
    pinned: false,
    archived: false,
    completed: false,
    hideTitle: true,
  };
}

export function countdownTarget(
  date: string,
  time: string,
  zone: string,
): CountdownTarget {
  plainDate(date);
  // Intl rejects invalid zones and normalizes supported zone aliases.
  const namedZone = new Intl.DateTimeFormat(undefined, {
    timeZone: zone,
  }).resolvedOptions().timeZone;
  if (!zone || /^[+-]/.test(namedZone))
    throw new Error("Enter a named time zone, such as Europe/London.");
  return time
    ? { kind: "time", ...taskMoment(date + "T" + time, namedZone) }
    : { kind: "date", date, zone: namedZone };
}

export function checkCountdown(fields: CountdownFields) {
  if (!fields.name.trim() || fields.name.length > 100)
    throw new Error("Enter a countdown title of up to 100 characters.");
  if (
    !Object.hasOwn(countdownCategories, fields.category) ||
    !countdownAccents.includes(fields.accent)
  )
    throw new Error("Choose an event type and accent color.");
  if (fields.category === "exam") {
    if (!fields.exam?.subject.trim() || fields.exam.subject.length > 100)
      throw new Error("Enter an examination subject of up to 100 characters.");
  } else if (fields.exam) {
    throw new Error(
      "Subject and revision plan are available for examinations.",
    );
  }
  const { target } = fields;
  if (target.kind === "date") {
    countdownTarget(target.date, "", target.zone);
  } else {
    // Preserve saved instants if time-zone rules change after the event is saved.
    plainDate(target.local.slice(0, 10));
    dayAt(target.at, target.zone);
    if (!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(target.local))
      throw new Error("Enter a valid target time.");
  }
}

type CountdownSchedule =
  | Exclude<CountdownTarget, { kind: "time" }>
  | { kind: "time"; zone: string; at: number };

export function countdownStatus(
  target: CountdownSchedule,
  completed: boolean,
  now: number,
) {
  if (completed) return "Completed";
  const today = dayAt(now, target.zone);
  const date =
    target.kind === "date"
      ? plainDate(target.date)
      : dayAt(target.at, target.zone);
  const days = today.until(date, { largestUnit: "days" }).days;
  if (days < 0 || (target.kind === "time" && now > target.at)) return "Overdue";
  if (days === 0) return "Today";
  return days === 1 ? "1 day remaining" : days + " days remaining";
}

// Scoped readers receive only render data. The scheduling fields let a widget
// recompute its status after midnight or suspension without further disclosure.
export interface CountdownWidgetSnapshot {
  target: CountdownSchedule;
  accent: CountdownFields["accent"];
  completed: boolean;
  title?: string;
}

export interface CountdownWidgetPort {
  readCountdownWidget(
    grant: string,
  ): Promise<CountdownWidgetSnapshot | undefined>;
}

export function countdownWidgetSnapshot(
  countdown: Countdown,
): CountdownWidgetSnapshot {
  const { target, accent, completed, hideTitle, name } = countdown;
  const schedule =
    target.kind === "date"
      ? { kind: target.kind, date: target.date, zone: target.zone }
      : { kind: target.kind, at: target.at, zone: target.zone };
  return {
    target: schedule,
    accent,
    completed,
    ...(!hideTitle && { title: name }),
  };
}
