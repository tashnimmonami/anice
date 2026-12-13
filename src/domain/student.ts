import { plainDate } from "./tasks";
import type { WorkspaceId } from "./workspace";

export const academicTypes = [
  "course",
  "semester",
  "subject",
  "topic",
  "question",
  "revision",
  "policy",
] as const;
export const studyLinks = [
  "notebook",
  "lecture",
  "assignment",
  "examination",
  "deadline-task",
  "deadline-countdown",
  "focus",
  "goal",
  "roadmap",
] as const;
export type StudyLink = { type: (typeof studyLinks)[number]; id: string };
export const sourceKinds = {
  notebook: "notebook",
  lecture: "note",
  assignment: "task",
  examination: "countdown",
  "deadline-task": "task",
  "deadline-countdown": "countdown",
  focus: "focus",
  goal: "goal",
  roadmap: "roadmap",
} as const satisfies Record<StudyLink["type"], string>;

export type GradeRule = { label: string; points?: number };
export const gradeWeights = ["credits", "equal"] as const;
export const excusedPolicies = ["exclude", "absent", "present"] as const;
export type InstitutionRules = {
  name: string;
  scale: number;
  decimals: number;
  weights: (typeof gradeWeights)[number];
  grades: GradeRule[];
  threshold: number;
  excused: (typeof excusedPolicies)[number];
};
export interface RevisionSettings {
  from: string;
  through: string;
  weekdays: number[];
  excluded: string[];
  topicIds: string[];
  moves: RevisionEntry[];
}

export type RevisionEntry = { topicId: string; date: string };

type AcademicFields =
  | { type: "course"; name: string }
  | {
      type: "semester";
      name: string;
      parentId: string;
      from?: string;
      through?: string;
    }
  | {
      type: "subject";
      name: string;
      parentId: string;
      links: StudyLink[];
      credits?: number;
      grade?: string;
      omitGrade: boolean;
    }
  | { type: "topic"; name: string; parentId: string; completed: boolean }
  | { type: "question"; name: string; parentId: string }
  | ({ type: "revision"; name: string; parentId: string } & RevisionSettings)
  | ({ type: "policy" } & InstitutionRules);

export type AcademicType = AcademicFields["type"];
export type Academic<T extends AcademicType = AcademicType> = Extract<
  AcademicFields,
  { type: T }
> & { kind: "academic"; id: string; revision: number };
export type AcademicDraft<T extends AcademicType = AcademicType> = Extract<
  AcademicFields,
  { type: T }
>;
export const institutionId = "academic-institution-policy";
export const academicParent = {
  semester: "course",
  subject: "semester",
  topic: "subject",
  question: "topic",
  revision: "subject",
} as const;

export function academicOf<T extends AcademicType>(
  items: readonly Academic[],
  type: T,
): Academic<T>[] {
  return items.filter((item): item is Academic<T> => item.type === type);
}

export function studentHref(
  workspace: WorkspaceId,
  view: string,
  subject?: string,
) {
  return (
    "/student?" +
    new URLSearchParams({ workspace, view, ...(subject && { subject }) })
  );
}

function inRange(number: number, min: number, max: number) {
  return Number.isFinite(number) && number >= min && number <= max;
}

export function checkAcademicId(value: string) {
  if (!/^[a-z0-9-]{1,100}$/i.test(value))
    throw new Error("An academic record has an invalid identifier.");
}

export function checkRules(rules: InstitutionRules) {
  if (
    !inRange(rules.scale, 0.01, 100) ||
    !Number.isInteger(rules.decimals) ||
    !inRange(rules.decimals, 0, 4) ||
    !gradeWeights.includes(rules.weights) ||
    !excusedPolicies.includes(rules.excused) ||
    !inRange(rules.threshold, 0, 100)
  )
    throw new Error(
      "Enter a scale from 0.01 to 100, up to four display decimals, and an attendance threshold from 0 to 100.",
    );
  if (
    Math.abs(rules.threshold * 100 - Math.round(rules.threshold * 100)) > 1e-8
  )
    throw new Error(
      "Use up to two decimal places for the attendance threshold.",
    );
  const labels = new Set<string>();
  for (const grade of rules.grades) {
    if (
      !grade.label.trim() ||
      grade.label.length > 30 ||
      labels.has(grade.label) ||
      (grade.points !== undefined && !inRange(grade.points, 0, rules.scale))
    )
      throw new Error(
        "Use unique grade labels and points within your scale. Leave points empty to exclude a grade.",
      );
    labels.add(grade.label);
  }
  if (labels.size > 100) throw new Error("Use up to 100 grade labels.");
}

export function availableRevisionDays(settings: RevisionSettings) {
  const first = plainDate(settings.from);
  const last = plainDate(settings.through);
  const span = first.until(last).days;
  if (span < 0 || span > 365)
    throw new Error("Choose a revision date range of up to 366 days.");
  const weekdays = new Set(settings.weekdays);
  if (
    !weekdays.size ||
    weekdays.size !== settings.weekdays.length ||
    settings.weekdays.some(
      (day) => !Number.isInteger(day) || day < 1 || day > 7,
    )
  )
    throw new Error("Choose the weekdays available for revision.");
  const excluded = new Set(
    settings.excluded.map((date) => plainDate(date).toString()),
  );
  if (
    excluded.size !== settings.excluded.length ||
    settings.excluded.some(
      (date) => date < settings.from || date > settings.through,
    )
  )
    throw new Error("Enter unique excluded dates inside the revision range.");
  const days: string[] = [];
  for (let step = 0; step <= span; step++) {
    const date = first.add({ days: step });
    if (weekdays.has(date.dayOfWeek) && !excluded.has(date.toString()))
      days.push(date.toString());
  }
  if (!days.length) throw new Error("The plan has no available revision days.");
  return days;
}

export function revisionSchedule(settings: RevisionSettings): RevisionEntry[] {
  if (
    !settings.topicIds.length ||
    new Set(settings.topicIds).size !== settings.topicIds.length ||
    settings.topicIds.length > 500
  )
    throw new Error("Select between 1 and 500 topics.");
  settings.topicIds.forEach(checkAcademicId);
  const days = availableRevisionDays(settings);
  const candidates = new Set(settings.topicIds);
  const available = new Set(days);
  const moves = new Map(
    settings.moves.map(({ topicId, date }) => [topicId, date]),
  );
  if (
    moves.size !== settings.moves.length ||
    settings.moves.some(
      ({ topicId, date }) => !candidates.has(topicId) || !available.has(date),
    )
  )
    throw new Error("A moved topic must use an available date.");
  return settings.topicIds.map((topicId, index) => {
    const fraction =
      days.length >= settings.topicIds.length
        ? index / Math.max(1, settings.topicIds.length - 1)
        : index / settings.topicIds.length;
    const offset =
      days.length >= settings.topicIds.length
        ? Math.round(fraction * (days.length - 1))
        : Math.floor(fraction * days.length);
    return { topicId, date: moves.get(topicId) ?? days[offset]! };
  });
}

export function checkAcademic(draft: AcademicDraft) {
  const limit = draft.type === "question" ? 1000 : 200;
  if (!draft.name.trim() || draft.name.length > limit)
    throw new Error(
      "Enter a name or question of up to " + limit + " characters.",
    );
  if ("parentId" in draft) checkAcademicId(draft.parentId);
  if (draft.type === "semester") {
    if (draft.from) plainDate(draft.from);
    if (draft.through) plainDate(draft.through);
    if (draft.from && draft.through && draft.from > draft.through)
      throw new Error("The semester end must be on or after its start.");
  }
  if (draft.type === "subject") {
    if (draft.credits !== undefined && !inRange(draft.credits, 0, 1000))
      throw new Error("Enter credits from 0 to 1,000.");
    if (
      draft.grade !== undefined &&
      (!draft.grade.trim() || draft.grade.length > 30)
    )
      throw new Error("Enter a grade label of up to 30 characters.");
    const keys = new Set<string>();
    for (const link of draft.links) {
      checkAcademicId(link.id);
      if (!studyLinks.includes(link.type))
        throw new Error("Choose a supported study link.");
      keys.add(link.type + ":" + link.id);
    }
    if (keys.size !== draft.links.length || keys.size > 500)
      throw new Error("Use up to 500 unique study links.");
  }
  if (draft.type === "revision") revisionSchedule(draft);
  if (draft.type === "policy") checkRules(draft);
}

export interface AttendanceInput {
  present: number;
  absent: number;
  excused: number;
}
export function attendance(input: AttendanceInput, rules: InstitutionRules) {
  if (
    Object.values(input).some(
      (count) => !Number.isInteger(count) || !inRange(count, 0, 100_000),
    )
  )
    throw new Error("Enter whole session counts from 0 to 100,000.");
  checkRules(rules);
  const present =
    input.present + (rules.excused === "present" ? input.excused : 0);
  const total =
    input.present +
    input.absent +
    (rules.excused === "exclude" ? 0 : input.excused);
  const target = Math.round(rules.threshold * 100);
  const gap = target * total - present * 10_000;
  const value = total ? (100 * present) / total : undefined;
  return {
    value,
    present,
    total,
    meets: total > 0 && gap <= 0,
    needed:
      gap <= 0
        ? 0
        : target === 10_000
          ? undefined
          : Math.ceil(gap / (10_000 - target)),
  };
}

export function gradeAverage(
  subjects: readonly Academic<"subject">[],
  rules: InstitutionRules,
) {
  checkRules(rules);
  const grades = new Map(
    rules.grades.map(({ label, points }) => [label, points]),
  );
  const issues: string[] = [];
  let numerator = 0;
  let units = 0;
  let included = 0;
  let excluded = 0;
  let ungraded = 0;
  for (const subject of subjects) {
    if (subject.omitGrade) excluded++;
    else if (subject.grade === undefined) ungraded++;
    else if (!grades.has(subject.grade))
      issues.push(
        subject.name + " has an unmapped grade (" + subject.grade + ").",
      );
    else {
      const points = grades.get(subject.grade);
      const weight = rules.weights === "equal" ? 1 : subject.credits;
      if (points === undefined || weight === 0) excluded++;
      else if (weight === undefined)
        issues.push(subject.name + " needs a credit value.");
      else {
        numerator += points * weight;
        units += weight;
        included++;
      }
    }
  }
  return {
    value: !issues.length && units ? numerator / units : undefined,
    included,
    excluded,
    ungraded,
    units,
    issues,
  };
}
