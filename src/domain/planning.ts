import { normalizeCountdown } from "./countdowns";
import { dayAt, normalizeTask, plainDate, taskMoment } from "./tasks";
import { namedZone } from "./timing";
import type { WorkspaceId, WorkspaceItem } from "./workspace";

export const frequencies = ["daily", "weekly", "custom"] as const;
export type HabitSchedule = {
  frequency: (typeof frequencies)[number];
  weekdays: number[];
  reminder?: string;
};
export type HabitVersion = HabitSchedule & { from: string };
export type HabitFields = {
  name: string;
  zone: string;
  schedule: HabitSchedule;
  streak: "off" | "show";
  grace: number;
  excuseSkips: boolean;
};
export type Habit = Omit<HabitFields, "schedule"> & {
  kind: "habit";
  id: string;
  revision: number;
  schedules: HabitVersion[];
};
export const habitStates = ["completed", "skipped"] as const;
export type HabitState = (typeof habitStates)[number];
export type HabitEntry = {
  kind: "habit-entry";
  id: string;
  habitId: string;
  period: string;
  day: string;
  state: HabitState;
  at: number;
  revision: number;
};
export type HabitOccurrence = {
  period: string;
  end: string;
  schedule: HabitVersion;
};

export function checkSchedule(schedule: HabitSchedule) {
  if (
    !frequencies.includes(schedule.frequency) ||
    !Array.isArray(schedule.weekdays) ||
    new Set(schedule.weekdays).size !== schedule.weekdays.length ||
    schedule.weekdays.some(
      (day) => !Number.isInteger(day) || day < 1 || day > 7,
    ) ||
    (schedule.frequency === "custom"
      ? !schedule.weekdays.length
      : !!schedule.weekdays.length)
  )
    throw new Error(
      "Choose a schedule and select weekdays for a custom schedule.",
    );
  if (
    schedule.reminder !== undefined &&
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(schedule.reminder)
  )
    throw new Error("Enter a valid reminder time.");
}

export function checkName(name: string) {
  if (!name.trim() || name.length > 200)
    throw new Error("Enter a name of up to 200 characters.");
}

export function checkHabit(fields: HabitFields) {
  checkName(fields.name);
  namedZone(fields.zone);
  checkSchedule(fields.schedule);
  if (
    !["off", "show"].includes(fields.streak) ||
    !Number.isInteger(fields.grace) ||
    fields.grace < 0 ||
    fields.grace > 7 ||
    typeof fields.excuseSkips !== "boolean"
  )
    throw new Error("Choose up to seven consecutive occurrences of grace.");
}

const dayBefore = (day: string) =>
  plainDate(day).subtract({ days: 1 }).toString();
const weekStart = (day: ReturnType<typeof plainDate>) =>
  day.subtract({ days: day.dayOfWeek - 1 });

export function scheduleOn(habit: Habit, date: string) {
  const next = habit.schedules.findIndex(({ from }) => from > date);
  return next < 0 ? habit.schedules.at(-1) : habit.schedules[next - 1];
}

export function reviseSchedule(
  habit: Habit | undefined,
  schedule: HabitSchedule,
  today: string,
) {
  if (!habit) return [{ ...schedule, from: today }];
  const active = scheduleOn(habit, today);
  const latest = habit.schedules.at(-1)!;
  const same = (other: HabitVersion) =>
    schedule.frequency === other.frequency &&
    schedule.reminder === other.reminder &&
    schedule.weekdays.join(",") === other.weekdays.join(",");
  if (same(latest)) return habit.schedules;
  const past = habit.schedules.filter(({ from }) => from <= today);
  if (!active)
    throw new Error("The device date precedes this habit’s start date.");
  if (same(active)) return past;
  const date = plainDate(today);
  const from = (
    active.frequency === "weekly"
      ? weekStart(date).add({ weeks: 1 })
      : date.add({ days: 1 })
  ).toString();
  return [...past, { ...schedule, from }];
}

export function habitOccurrence(
  habit: Habit,
  date: string,
): HabitOccurrence | undefined {
  const schedule = scheduleOn(habit, date);
  if (!schedule) return undefined;
  const day = plainDate(date);
  if (
    schedule.frequency === "custom" &&
    !schedule.weekdays.includes(day.dayOfWeek)
  )
    return undefined;
  if (schedule.frequency !== "weekly")
    return { period: date, end: date, schedule };
  const monday = weekStart(day);
  const period = monday.toString();
  return {
    period: period < schedule.from ? schedule.from : period,
    end: monday.add({ days: 6 }).toString(),
    schedule,
  };
}

export const habitEntryId = (habit: string, period: string) =>
  habit + "-" + period;
export const planningActivityId = (
  source: "habit" | "milestone",
  workspace: WorkspaceId,
  id: string,
) => source + ":" + workspace + ":" + id;

export function habitReminder(
  habit: Habit,
  now: number,
  entries: ReadonlyMap<string, HabitEntry>,
) {
  const today = dayAt(now, habit.zone).toString();
  const occurrence = habitOccurrence(habit, today);
  const reminder = occurrence?.schedule.reminder;
  return !!(
    occurrence &&
    reminder &&
    !entries.has(habitEntryId(habit.id, occurrence.period)) &&
    taskMoment(occurrence.period + "T" + reminder, habit.zone, true).at <= now
  );
}

export function habitStreak(
  habit: Habit,
  today: string,
  entries: ReadonlyMap<string, HabitEntry>,
) {
  let date = today;
  let count = 0;
  let gaps = 0;
  const start = plainDate(today).subtract({ years: 1 }).toString();
  const earliest = habit.schedules[0]!.from;
  while (date >= earliest && date >= start) {
    const occurrence = habitOccurrence(habit, date);
    if (occurrence) {
      const state = entries.get(
        habitEntryId(habit.id, occurrence.period),
      )?.state;
      if (state === "completed") {
        count++;
        gaps = 0;
      } else if (
        !(state === "skipped" && habit.excuseSkips) &&
        occurrence.end < today
      ) {
        if (++gaps > habit.grace) break;
      }
    }
    date = dayBefore(occurrence?.period ?? date);
  }
  return count;
}

export const planKinds = ["project", "goal", "roadmap"] as const;
export type PlanKind = (typeof planKinds)[number];
export const planRules = ["manual", "linked", "milestones"] as const;
export type PlanRule = (typeof planRules)[number];
export const planLinkKinds = ["note", "task", "countdown", "resource"] as const;
export type PlanLink = { kind: (typeof planLinkKinds)[number]; id: string };
export type Resource = { title: string; url: string };
export type PlanFields = {
  name: string;
  links: PlanLink[];
  resources: Resource[];
  rule: PlanRule;
  confirmed: boolean;
  assessment?: number;
  archived: boolean;
};
export type Progress = { done: number; total: number };
export type RuleSnapshot = Progress & {
  at: number;
  rule: PlanRule;
  links?: PlanLink[];
};
export type PlanDetails = PlanFields & {
  revision: number;
  history: RuleSnapshot[];
};
export type Plan = {
  [K in PlanKind]: PlanDetails & { kind: K; id: string };
}[PlanKind];
export type PlanRecord = Plan | { kind: "project"; id: string; name: string };
export type MilestoneFields = {
  name: string;
  order: number;
  links: PlanLink[];
  resources: Resource[];
  rule: "manual" | "linked";
};
export type Milestone = MilestoneFields & {
  kind: "milestone";
  id: string;
  planKind: PlanKind;
  planId: string;
  revision: number;
  completedAt?: number;
};
export type RevisionRef = { id: string; revision: number };

export function normalizePlan(record: PlanRecord): Plan {
  return "revision" in record
    ? record
    : {
        ...record,
        revision: 0,
        rule: "milestones",
        confirmed: false,
        archived: false,
        links: [],
        resources: [],
        history: [],
      };
}

export function checkPlanFields(fields: PlanFields | MilestoneFields) {
  checkName(fields.name);
  if (
    !planRules.includes(fields.rule) ||
    (fields.rule === "linked" && !measuredLinks(fields.links).length)
  )
    throw new Error(
      "Link at least one task or countdown to use linked completion.",
    );
  if ("order" in fields) {
    if (
      !Number.isSafeInteger(fields.order) ||
      fields.order < 1 ||
      fields.order > 9999 ||
      !["manual", "linked"].includes(fields.rule)
    )
      throw new Error(
        "Enter a milestone order from 1 to 9999 and choose a completion rule.",
      );
  } else if (
    fields.assessment !== undefined &&
    (!Number.isInteger(fields.assessment) ||
      fields.assessment < 0 ||
      fields.assessment > 100)
  ) {
    throw new Error("Enter a self-assessment from 0 to 100.");
  }
  const keys = new Set<string>();
  for (const link of fields.links) {
    const key = link.kind + ":" + link.id;
    if (
      keys.has(key) ||
      !planLinkKinds.includes(link.kind) ||
      !/^[a-z0-9-]{1,100}$/i.test(link.id)
    )
      throw new Error("Choose unique workspace links.");
    keys.add(key);
  }
  for (const { title, url } of fields.resources) {
    checkName(title);
    if (url.length > 2048 || !resourceUrl(url))
      throw new Error("Enter an HTTP or HTTPS resource URL.");
  }
}

export function resourceUrl(value: string) {
  try {
    const url = new URL(value);
    if (
      ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return url.href;
  } catch {
    return undefined;
  }
}

export function measuredLinks(links: readonly PlanLink[]) {
  return links.filter(({ kind }) => kind === "task" || kind === "countdown");
}

export function linksProgress(
  links: readonly PlanLink[],
  items: readonly WorkspaceItem[],
): Progress {
  const measured = measuredLinks(links);
  const done = new Set<string>();
  const recurring = new Set(
    items.flatMap((item) =>
      item.kind === "task-completion" && item.recurring ? [item.taskId] : [],
    ),
  );
  for (const item of items) {
    if (
      item.kind === "task" &&
      (normalizeTask(item).status === "completed" || recurring.has(item.id))
    )
      done.add("task:" + item.id);
    if (item.kind === "countdown" && normalizeCountdown(item).completed)
      done.add("countdown:" + item.id);
  }
  return {
    done: measured.filter(({ kind, id }) => done.has(kind + ":" + id)).length,
    total: measured.length,
  };
}

export function planMilestones(
  plan: Pick<Plan, "kind" | "id">,
  items: readonly WorkspaceItem[],
) {
  return items
    .filter(
      (item): item is Milestone =>
        item.kind === "milestone" &&
        item.planKind === plan.kind &&
        item.planId === plan.id,
    )
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export function planProgress(
  plan: Plan,
  items: readonly WorkspaceItem[],
): Progress {
  if (plan.rule === "manual") return { done: Number(plan.confirmed), total: 1 };
  if (plan.rule === "linked") return linksProgress(plan.links, items);
  const milestones = planMilestones(plan, items);
  return {
    done: milestones.filter(({ completedAt }) => completedAt !== undefined)
      .length,
    total: milestones.length,
  };
}

export function habitEntries(items: readonly WorkspaceItem[]) {
  return new Map(
    items.flatMap((item) =>
      item.kind === "habit-entry" ? [[item.id, item] as const] : [],
    ),
  );
}

export function planHref(
  workspace: WorkspaceId,
  plan: Pick<Plan, "kind" | "id">,
) {
  return (
    "/planning?" +
    new URLSearchParams({ workspace, view: plan.kind, item: plan.id })
  );
}
