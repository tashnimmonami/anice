import { checkLearning } from "../../domain/learning";
import {
  academicParent,
  academicTypes,
  checkAcademic,
  excusedPolicies,
  gradeWeights,
  institutionId,
  studyLinks,
  type Academic,
  type InstitutionRules,
  type StudyLink,
} from "../../domain/student";
import {
  checkHabit,
  checkSchedule,
  checkPlanFields,
  frequencies,
  habitEntryId,
  habitOccurrence,
  habitStates,
  planKinds,
  planLinkKinds,
  planRules,
  planningActivityId,
  type Habit,
  type HabitEntry,
  type HabitVersion,
  type Milestone,
  type Plan,
  type PlanKind,
  type PlanLink,
  type PlanRule,
} from "../../domain/planning";
import {
  activityCategories,
  activityDay,
  checkActivityAmount,
  manualActivityCategories,
  taskActivityId,
  type ActivityArchive,
  type ActivityEvent,
  type ManualActivityCategory,
} from "../../domain/activity";
import type { WorkspaceId } from "../../domain/workspace";
import {
  checkCountdown,
  countdownAccents,
  countdownCategories,
  type Countdown,
  type CountdownLink,
} from "../../domain/countdowns";
import {
  checkTaskFields,
  plainDate,
  taskFrequencies,
  taskLinkKinds,
  taskPriorities,
  taskQuadrants,
  taskStatuses,
  type TaskFields,
} from "../../domain/tasks";
import * as Y from "yjs";
import type { PortableWorkspace } from "../../domain/portableWorkspace";
import {
  portableArchiveLimit,
  portableEntryLimit,
  portableRowLimit,
} from "../../domain/portableWorkspace";
import {
  isNoteVisible,
  isWorkspaceVisible,
  searchableCollections,
  type Collection,
} from "../../domain/workspaceAccess";

import {
  checkTimingSettings,
  namedZone,
  phases,
  type TimingArchive,
  type TimerSession,
} from "../../domain/timing";

const format = "anice-workspace-backup";
const formatVersion = 9;
const maxArchiveSize = portableArchiveLimit;
const maxEntrySize = portableEntryLimit;
const pathPattern = /^(?:metadata\.json|payload\/[1-9][0-9]{0,5}\.bin)$/;
type Entry = { path: string; sha256: string; data: string };

function invalid(message: string): never {
  throw new Error(message);
}

export async function digest(bytes: Uint8Array) {
  const value = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(value), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function encode(bytes: Uint8Array) {
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 16384)
    parts.push(String.fromCharCode(...bytes.subarray(offset, offset + 16384)));
  return btoa(parts.join(""));
}

async function entry(path: string, bytes: Uint8Array): Promise<Entry> {
  if (bytes.length > maxEntrySize)
    invalid("A backup entry exceeds the 16 MiB limit.");
  return { path, sha256: await digest(bytes), data: encode(bytes) };
}

export async function createWorkspaceArchive(snapshot: PortableWorkspace) {
  validateRelationships(snapshot);
  const binary: { path: string; bytes: Uint8Array }[] = [];
  const metadata = JSON.stringify(snapshot, (_key, value: unknown) => {
    if (!(value instanceof Uint8Array)) return value;
    const path = "payload/" + (binary.length + 1) + ".bin";
    binary.push({ path, bytes: value });
    return path;
  });
  const metadataBytes = new TextEncoder().encode(metadata);
  const encodedSize = [{ bytes: metadataBytes }, ...binary].reduce(
    (size, { bytes }) => {
      if (bytes.length > maxEntrySize)
        invalid("A backup entry exceeds the 16 MiB limit.");
      return size + 4 * Math.ceil(bytes.length / 3) + 192;
    },
    128,
  );
  if (binary.length >= portableRowLimit || encodedSize > maxArchiveSize)
    invalid("This workspace backup exceeds the 64 MiB archive limit.");
  const entries = [await entry("metadata.json", metadataBytes)];
  for (const { path, bytes } of binary) entries.push(await entry(path, bytes));
  return new Blob(
    [JSON.stringify({ format, version: formatVersion, entries })],
    { type: "application/json" },
  );
}

type RecordValue = Record<string, unknown>;
function record(value: unknown): RecordValue {
  if (!value || typeof value !== "object" || Array.isArray(value))
    invalid("A backup record is invalid.");
  return value as RecordValue;
}

function array(value: unknown): unknown[] {
  if (!Array.isArray(value) || value.length > portableRowLimit)
    invalid("A backup collection is invalid or too large.");
  return value;
}

function text(value: unknown) {
  if (typeof value !== "string" || value.length > 4096)
    invalid("A backup field is invalid.");
  return value;
}
function id(value: unknown) {
  if (!/^[a-z0-9-]{1,100}$/i.test(text(value)))
    invalid("A backup identifier is invalid.");
  return value as string;
}
function time(value: unknown) {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > 8.64e15
  )
    invalid("A backup number is invalid.");
  return value;
}
function choice(value: unknown, permitted: readonly string[]) {
  if (!permitted.includes(text(value))) invalid("A backup option is invalid.");
  return value as string;
}
function bool(value: unknown) {
  if (typeof value !== "boolean") invalid("A backup flag is invalid.");
  return value;
}
function optional(value: unknown, check: (value: unknown) => unknown) {
  return value === undefined ? undefined : check(value);
}
function nullable(value: unknown, check: (value: unknown) => unknown) {
  return value === null ? null : check(value);
}
function calendar(value: unknown) {
  const date = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)))
    invalid("A backup date is invalid.");
  return date;
}
function retention(value: unknown) {
  const policy = record(value);
  function days(value: unknown) {
    const period = time(value);
    if (period < 1 || period > 3650)
      invalid("A backup retention period is invalid.");
    return period;
  }
  return {
    historyDays: nullable(policy.historyDays, days),
    trashDays: nullable(policy.trashDays, days),
    attachmentCleanup: choice(policy.attachmentCleanup, [
      "keep",
      "remove-unreferenced",
    ]),
  };
}
function preferences(value: unknown) {
  const prefs = record(value);
  return {
    view: optional(prefs.view, (v) => choice(v, ["list", "gallery"])),
    sort: optional(prefs.sort, (v) =>
      choice(v, ["title", "created", "modified"]),
    ),
    direction: optional(prefs.direction, (v) =>
      choice(v, ["ascending", "descending"]),
    ),
    pinsFirst: optional(prefs.pinsFirst, bool),
  };
}
const vault = (value: unknown) =>
  optional(value, (v) => choice(v, ["locked", "unlocked"]));
function reference(row: RecordValue) {
  return { workspaceId: id(row.workspaceId), noteId: id(row.noteId) };
}

function moment(value: unknown) {
  const row = record(value);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text(row.local)) ||
    typeof row.at !== "number" ||
    !Number.isSafeInteger(row.at) ||
    Math.abs(row.at) > 8.64e15
  )
    invalid("A backup task time is invalid.");
  return { local: text(row.local), zone: text(row.zone), at: row.at };
}
function taskDue(value: unknown) {
  const row = record(value);
  const kind = choice(row.kind, ["date", "time"]);
  return kind === "date"
    ? { kind, date: calendar(row.date) }
    : { kind, ...moment(row) };
}

const timerOutcomes = ["completed", "cancelled", "interrupted"] as const;

function decodeTiming(value: unknown): TimingArchive {
  const source = record(value);
  const settings = record(source.settings);
  const minutes = record(settings.minutes);
  const history = array(source.history).map((row): TimerSession => {
    const session = record(row);
    const kind = choice(session.kind, [
      ...phases,
      "stopwatch",
    ]) as TimerSession["kind"];
    const outcome = choice(
      session.outcome,
      timerOutcomes,
    ) as TimerSession["outcome"];
    const goal = text(session.goal);
    const elapsedMs = time(session.elapsedMs);
    const startedAt = time(session.startedAt);
    const endedAt = time(session.endedAt);
    const durationMs =
      session.durationMs === undefined ? undefined : time(session.durationMs);
    const transitions = array(session.transitions).map((row) => {
      const transition = record(row);
      return {
        type: choice(transition.type, [
          "start",
          "pause",
          "resume",
          ...timerOutcomes,
        ]) as TimerSession["transitions"][number]["type"],
        at: time(transition.at),
        elapsedMs: time(transition.elapsedMs),
      };
    });
    if (
      goal.length > 240 ||
      endedAt < startedAt ||
      (kind === "stopwatch"
        ? durationMs !== undefined
        : durationMs === undefined ||
          durationMs < 60_000 ||
          durationMs > 10_800_000 ||
          elapsedMs > durationMs ||
          (outcome === "completed" && elapsedMs !== durationMs)) ||
      transitions.length < 2 ||
      transitions[0]?.type !== "start" ||
      transitions[0]?.at !== startedAt ||
      transitions[0]?.elapsedMs !== 0 ||
      transitions.at(-1)?.type !== outcome ||
      transitions.at(-1)?.elapsedMs !== elapsedMs ||
      transitions.at(-1)?.at !== endedAt ||
      transitions
        .slice(1, -1)
        .some(
          (transition, index) =>
            transition.type !== (index % 2 ? "resume" : "pause"),
        ) ||
      transitions
        .slice(0, -1)
        .some(
          (transition, index) =>
            transition.elapsedMs >
            (transitions[index + 1]?.elapsedMs ?? elapsedMs),
        )
    )
      invalid("A timer session or transition is invalid.");
    return {
      id: id(session.id),
      kind,
      outcome,
      goal,
      startedAt,
      endedAt,
      durationMs,
      elapsedMs,
      transitions,
    };
  });
  const focuses = time(source.focuses);
  if (focuses > 12) invalid("The focus session count is invalid.");
  return {
    settings: checkTimingSettings({
      minutes: {
        focus: time(minutes.focus),
        "short-break": time(minutes["short-break"]),
        "long-break": time(minutes["long-break"]),
      },
      longBreakEvery: time(settings.longBreakEvery),
      zones: array(settings.zones).map(text),
    }),
    focuses,
    nextPhase: choice(source.nextPhase, phases) as TimingArchive["nextPhase"],
    history,
  };
}

function decodeActivity(value: unknown): ActivityArchive {
  const data = record(value);
  const zone = namedZone(text(data.zone));
  const events = array(data.events).map((value): ActivityEvent => {
    const row = record(value);
    const category = choice(
      row.category,
      Object.keys(activityCategories),
    ) as ActivityEvent["category"];
    const source = choice(row.source, [
      "focus",
      "task",
      "note",
      "manual",
      "review",
      "habit",
      "milestone",
    ]) as ActivityEvent["source"];
    const day = plainDate(text(row.day)).toString();
    const at = time(row.at);
    const quantity = time(row.quantity);
    const revision = time(row.revision);
    const eventId = text(row.id);
    const workspaceId =
      row.workspaceId === undefined
        ? undefined
        : (id(row.workspaceId) as WorkspaceId);
    const reference =
      row.reference === undefined ? undefined : text(row.reference);
    const label = row.label === undefined ? undefined : text(row.label);
    const excluded =
      row.excluded === undefined ? undefined : bool(row.excluded);
    checkActivityAmount(category, at, quantity);
    if (
      revision < 1 ||
      (label !== undefined && (source !== "manual" || label.length > 120)) ||
      (excluded !== undefined && source !== "focus")
    )
      invalid("A backup activity record is invalid.");
    if (source === "focus") {
      if (
        category !== "focus" ||
        workspaceId ||
        eventId !== "focus:" + id(reference)
      )
        invalid("A backup focus activity is invalid.");
    } else if (source === "review") {
      if (
        !workspaceId ||
        quantity !== 1 ||
        category !== "flashcards" ||
        eventId !== "review:" + workspaceId + ":" + id(reference)
      )
        invalid("Invalid flashcard activity.");
    } else if (source === "note") {
      if (
        category !== "notes" ||
        !workspaceId ||
        quantity !== 1 ||
        eventId !== "note:" + id(reference) + ":" + day
      )
        invalid("A backup note activity is invalid.");
    } else if (source === "task") {
      const [workspace, task, extra] = reference?.split("/") ?? [];
      const occurrence = Number(eventId.split(":").at(-1));
      if (
        category !== "tasks" ||
        !workspaceId ||
        workspace !== workspaceId ||
        !task ||
        extra !== undefined ||
        quantity !== 1 ||
        !Number.isSafeInteger(occurrence) ||
        occurrence < 1 ||
        eventId !== taskActivityId(workspaceId, id(task), occurrence)
      )
        invalid("A backup task activity is invalid.");
    } else if (source === "habit" || source === "milestone") {
      if (
        !workspaceId ||
        quantity !== 1 ||
        category !== (source === "habit" ? "habits" : "milestones") ||
        eventId !== planningActivityId(source, workspaceId, id(reference))
      )
        invalid("A backup planning activity is invalid.");
    } else if (
      workspaceId ||
      reference ||
      !/^manual:[a-z0-9-]{1,80}$/i.test(eventId) ||
      !manualActivityCategories.includes(category as ManualActivityCategory)
    ) {
      invalid("A backup manual activity is invalid.");
    }
    // Validate the saved zone while carrying its original civil-day attribution.
    namedZone(text(row.zone));
    return {
      id: eventId,
      category,
      source,
      reference,
      workspaceId,
      at,
      zone: text(row.zone),
      day,
      quantity,
      label,
      excluded,
      revision,
    };
  });
  return { zone, events };
}

function decodePlanLinks(value: unknown): PlanLink[] {
  return array(value).map((value) => {
    const link = record(value);
    return {
      kind: choice(link.kind, planLinkKinds) as PlanLink["kind"],
      id: id(link.id),
    };
  });
}

function decodePlanFields(item: RecordValue) {
  return {
    name: text(item.name),
    links: decodePlanLinks(item.links),
    resources: array(item.resources).map((value) => {
      const resource = record(value);
      return { title: text(resource.title), url: text(resource.url) };
    }),
  };
}

function decodePlanningItem(item: RecordValue, itemId: string, kind: string) {
  const revision = time(item.revision);
  if (revision < 1) invalid("A planning revision is invalid.");
  if (kind === "habit") {
    const schedules = array(item.schedules).map((value) => {
      const schedule = record(value);
      const fields: HabitVersion = {
        from: plainDate(text(schedule.from)).toString(),
        frequency: choice(
          schedule.frequency,
          frequencies,
        ) as HabitVersion["frequency"],
        weekdays: array(schedule.weekdays).map(time),
        reminder:
          schedule.reminder === undefined ? undefined : text(schedule.reminder),
      };
      checkSchedule(fields);
      return fields;
    });
    if (
      !schedules.length ||
      schedules.some(
        ({ from }, index) => index > 0 && from <= schedules[index - 1]!.from,
      )
    )
      invalid("The habit schedule history is invalid.");
    const fields = {
      name: text(item.name),
      zone: text(item.zone),
      schedules,
      streak: choice(item.streak, ["off", "show"]) as Habit["streak"],
      grace: time(item.grace),
      excuseSkips: bool(item.excuseSkips),
    };
    checkHabit({ ...fields, schedule: schedules[0]! });
    return { ...fields, kind, id: itemId, revision } satisfies Habit;
  }
  if (kind === "habit-entry") {
    return {
      kind,
      id: itemId,
      revision,
      habitId: id(item.habitId),
      period: plainDate(text(item.period)).toString(),
      day: plainDate(text(item.day)).toString(),
      state: choice(item.state, habitStates) as HabitEntry["state"],
      at: time(item.at),
    } satisfies HabitEntry;
  }
  if (kind === "milestone") {
    const milestone: Milestone = {
      ...decodePlanFields(item),
      kind,
      id: itemId,
      revision,
      planId: id(item.planId),
      planKind: choice(item.planKind, planKinds) as PlanKind,
      order: time(item.order),
      rule: choice(item.rule, ["manual", "linked"]) as Milestone["rule"],
      completedAt:
        item.completedAt === undefined ? undefined : time(item.completedAt),
    };
    checkPlanFields(milestone);
    return milestone;
  }
  const plan: Plan = {
    ...decodePlanFields(item),
    kind: choice(kind, planKinds) as PlanKind,
    id: itemId,
    revision,
    rule: choice(item.rule, planRules) as PlanRule,
    confirmed: bool(item.confirmed),
    archived: bool(item.archived),
    assessment:
      item.assessment === undefined ? undefined : time(item.assessment),
    history: array(item.history).map((value) => {
      const snapshot = record(value);
      const done = time(snapshot.done);
      const total = time(snapshot.total);
      const rule = choice(snapshot.rule, planRules) as PlanRule;
      const links =
        snapshot.links === undefined
          ? undefined
          : decodePlanLinks(snapshot.links);
      if (
        done > total ||
        (rule === "linked" && (!links || links.length !== total))
      )
        invalid("A backup progress snapshot is invalid.");
      return { done, total, rule, links, at: time(snapshot.at) };
    }),
  };
  checkPlanFields(plan);
  return plan;
}

function decodeAcademic(item: RecordValue, recordId: string): Academic {
  const type = choice(item.type, academicTypes);
  const revision = time(item.revision);
  if (!revision || (recordId === institutionId) !== (type === "policy"))
    invalid("An academic record has invalid identity or revision.");
  const numeric = (value: unknown) => {
    if (typeof value !== "number" || !Number.isFinite(value))
      invalid("An academic number is invalid.");
    return value;
  };
  const base = {
    id: recordId,
    kind: "academic" as const,
    name: text(item.name),
    revision,
  };
  const parent = () => ({ parentId: id(item.parentId) });
  let academic: Academic;
  switch (type) {
    case "course":
      academic = { ...base, type };
      break;
    case "semester":
      academic = {
        ...base,
        type,
        ...parent(),
        from:
          item.from === undefined
            ? undefined
            : plainDate(text(item.from)).toString(),
        through:
          item.through === undefined
            ? undefined
            : plainDate(text(item.through)).toString(),
      };
      break;
    case "subject":
      academic = {
        ...base,
        type,
        ...parent(),
        omitGrade: bool(item.omitGrade),
        credits: item.credits === undefined ? undefined : numeric(item.credits),
        grade: item.grade === undefined ? undefined : text(item.grade),
        links: array(item.links).map((entry) => {
          const link = record(entry);
          return {
            type: choice(link.type, studyLinks) as StudyLink["type"],
            id: id(link.id),
          };
        }),
      };
      break;
    case "topic":
      academic = {
        ...base,
        type,
        ...parent(),
        completed: bool(item.completed),
      };
      break;
    case "question":
      academic = { ...base, type, ...parent() };
      break;
    case "revision":
      academic = {
        ...base,
        type,
        ...parent(),
        from: text(item.from),
        through: text(item.through),
        weekdays: array(item.weekdays).map(time),
        excluded: array(item.excluded).map(text),
        topicIds: array(item.topicIds).map(id),
        moves: array(item.moves).map((value) => {
          const move = record(value);
          return { topicId: id(move.topicId), date: text(move.date) };
        }),
      };
      break;
    case "policy":
      academic = {
        ...base,
        type,
        scale: numeric(item.scale),
        decimals: time(item.decimals),
        weights: choice(
          item.weights,
          gradeWeights,
        ) as InstitutionRules["weights"],
        threshold: numeric(item.threshold),
        excused: choice(
          item.excused,
          excusedPolicies,
        ) as InstitutionRules["excused"],
        grades: array(item.grades).map((entry) => {
          const grade = record(entry);
          return {
            label: text(grade.label),
            points:
              grade.points === undefined ? undefined : numeric(grade.points),
          };
        }),
      };
      break;
    default:
      return invalid("The academic record type is unsupported.");
  }
  checkAcademic(academic);
  return academic;
}

function decodeMetadata(
  value: unknown,
  payloads: Map<string, Uint8Array>,
  version: number,
) {
  const source = record(value);
  function bytes(value: unknown) {
    const key = text(value);
    if (!key.startsWith("payload/"))
      invalid("A backup binary reference is invalid.");
    const result = payloads.get(key);
    if (!result)
      invalid("A backup binary entry is missing or used more than once.");
    payloads.delete(key);
    return result;
  }
  const document = (value: unknown) => {
    const data = bytes(value);
    Y.decodeUpdate(data);
    return data;
  };
  const workspaces = array(source.workspaces).map((value) => {
    const row = record(value);
    const workspace = record(row.workspace);
    return {
      personal: bool(row.personal),
      workspace: {
        id: id(workspace.id),
        name: optional(workspace.name, text),
        preferences: optional(workspace.preferences, preferences),
        retention: optional(workspace.retention, retention),
        vaultState: vault(workspace.vaultState),
      },
    };
  });
  const notes = array(source.notes).map((value) => {
    const row = record(value);
    return {
      ...reference(row),
      locationWorkspaceId: id(
        row.locationWorkspaceId ??
          (version === 1 ? row.workspaceId : undefined),
      ),
      createdAt: time(row.createdAt),
      modifiedAt: time(
        row.modifiedAt ?? (version === 1 ? row.createdAt : undefined),
      ),
      trashedAt: optional(row.trashedAt, time),
      dailyDate: optional(row.dailyDate, calendar),
      containerId: optional(row.containerId, id),
      tags: optional(row.tags, (v) => array(v).map(text)),
      pinned: optional(row.pinned, bool),
      favorite: optional(row.favorite, bool),
      archived: optional(row.archived, bool),
      inbox: optional(row.inbox, bool),
      revisitAt: optional(row.revisitAt, (v) => nullable(v, time)),
      vaultState: vault(row.vaultState),
    };
  });
  const updates = array(source.updates).map((value) => {
    const row = record(value);
    return {
      ref: reference(record(row.ref)),
      updateId: id(row.updateId),
      bytes: document(row.bytes),
    };
  });
  const blobs = array(source.blobs).map((value) => {
    const row = record(value);
    return {
      workspaceId: id(row.workspaceId),
      id: id(row.id),
      mediaType: text(row.mediaType),
      bytes: bytes(row.bytes),
    };
  });
  const items = array(source.items).map((value) => {
    const row = record(value);
    const item = record(row.item);
    const base = { workspaceId: id(row.workspaceId) };
    const identity = { id: id(item.id), kind: text(item.kind) };
    switch (identity.kind) {
      case "notebook":
      case "folder":
        return {
          ...base,
          item: {
            ...identity,
            name: text(item.name),
            vaultState: vault(item.vaultState),
            ...(identity.kind === "folder" && {
              parentId: optional(item.parentId, id),
            }),
          },
        };
      case "attachment":
        return {
          ...base,
          item: {
            ...identity,
            name: text(item.name),
            blobId: id(item.blobId),
            noteId: id(item.noteId),
          },
        };
      case "task": {
        if (item.status === undefined)
          return {
            ...base,
            item: {
              ...identity,
              title: text(item.title),
              completed: bool(item.completed),
            },
          };
        if (version < 3)
          invalid("The backup version does not support rich tasks.");
        const fields = {
          title: text(item.title),
          status: choice(item.status, taskStatuses),
          priority: choice(item.priority, taskPriorities),
          quadrant: optional(item.quadrant, (value) =>
            choice(value, taskQuadrants),
          ),
          parentId: optional(item.parentId, id),
          due: optional(item.due, taskDue),
          deadline: optional(item.deadline, calendar),
          reminder: optional(item.reminder, moment),
          repeat: optional(item.repeat, (value) => {
            const repeat = record(value);
            return {
              unit: choice(repeat.unit, taskFrequencies),
              interval: time(repeat.interval),
            };
          }),
          links: array(item.links).map((value) => {
            const link = record(value);
            return { kind: choice(link.kind, taskLinkKinds), id: id(link.id) };
          }),
        } as TaskFields;
        checkTaskFields(fields, false);
        return {
          ...base,
          item: {
            ...identity,
            ...fields,
            createdAt: time(item.createdAt),
            revision: time(item.revision),
            occurrence: time(item.occurrence),
            completedAt: optional(item.completedAt, time),
            anchors: optional(item.anchors, (value) => {
              const anchors = record(value);
              const day = (value: unknown) => {
                const valueDay = time(value);
                if (valueDay < 1 || valueDay > 31)
                  invalid("A task recurrence anchor is invalid.");
                return valueDay;
              };
              return {
                due: optional(anchors.due, day),
                deadline: optional(anchors.deadline, day),
                reminder: optional(anchors.reminder, day),
              };
            }),
          },
        };
      }
      case "task-completion":
        return {
          ...base,
          item: {
            ...identity,
            taskId: id(item.taskId),
            occurrence: time(item.occurrence),
            completedAt: time(item.completedAt),
            previousStatus: choice(item.previousStatus, [
              "todo",
              "in-progress",
              "blocked",
            ]),
            source: choice(item.source, ["status"]),
            due: optional(item.due, taskDue),
            deadline: optional(item.deadline, calendar),
            recurring: bool(item.recurring),
          },
        };
      case "task-view":
        return {
          ...base,
          item: {
            ...identity,
            name: text(item.name),
            status: optional(item.status, (v) => choice(v, taskStatuses)),
            priority: optional(item.priority, (v) => choice(v, taskPriorities)),
            scope: optional(item.scope, (v) =>
              choice(v, ["all", "today", "upcoming", "overdue", "completed"]),
            ),
            projectId: optional(item.projectId, id),
          },
        };
      case "project":
        if (item.revision === undefined)
          return { ...base, item: { ...identity, name: text(item.name) } };
      // Rich projects and other planning records use the same portable item rows.
      // falls through
      case "goal":
      case "roadmap":
      case "habit":
      case "habit-entry":
      case "milestone":
        if (version < 7)
          invalid("The backup version does not support planning records.");
        return {
          ...base,
          item: decodePlanningItem(item, identity.id, identity.kind),
        };
      case "learning":
        if (version < 9) invalid("Unsupported learning archive version.");
        return { ...base, item: checkLearning(item) };
      case "academic":
        if (version < 8)
          invalid("The backup version does not support academic records.");
        return { ...base, item: decodeAcademic(item, identity.id) };
      case "countdown": {
        const name = text(item.name);
        if (item.revision === undefined)
          return {
            ...base,
            item: { ...identity, name, target: moment(item.target) },
          };
        if (version < 5)
          invalid("The backup version does not support event countdowns.");
        const target = record(item.target);
        const targetKind = choice(target.kind, ["date", "time"]);
        const linked = (value: unknown): CountdownLink => {
          const link = record(value);
          return {
            kind: choice(link.kind, ["note", "task"]) as CountdownLink["kind"],
            id: id(link.id),
          };
        };
        const exam = item.exam === undefined ? undefined : record(item.exam);
        const countdown: Countdown = {
          kind: "countdown",
          id: identity.id,
          name,
          revision: time(item.revision),
          category: choice(
            item.category,
            Object.keys(countdownCategories),
          ) as Countdown["category"],
          target:
            targetKind === "date"
              ? {
                  kind: "date",
                  date: calendar(target.date),
                  zone: text(target.zone),
                }
              : { kind: "time", ...moment(target) },
          accent: choice(item.accent, countdownAccents) as Countdown["accent"],
          linkedItem:
            item.linkedItem === undefined ? undefined : linked(item.linkedItem),
          exam: exam && {
            subject: text(exam.subject),
            revisionPlan:
              exam.revisionPlan === undefined
                ? undefined
                : linked(exam.revisionPlan),
          },
          pinned: bool(item.pinned),
          archived: bool(item.archived),
          completed: bool(item.completed),
          hideTitle: bool(item.hideTitle),
        };
        checkCountdown(countdown);
        return { ...base, item: countdown };
      }
      case "template":
        return {
          ...base,
          item: {
            ...identity,
            name: text(item.name),
            document: document(item.document),
          },
        };
      case "smart-folder": {
        const filter = record(item.filter);
        return {
          ...base,
          item: {
            ...identity,
            name: text(item.name),
            filter: {
              tags: array(filter.tags).map(text),
              tagMode: choice(filter.tagMode, ["all", "any"]),
              dateField: choice(filter.dateField, ["created", "modified"]),
              from: optional(filter.from, calendar),
              through: optional(filter.through, calendar),
              statuses: array(filter.statuses).map((v) =>
                choice(v, ["pinned", "favorite", "archived", "inbox"]),
              ),
            },
          },
        };
      }
      default:
        return invalid("A backup item type is unsupported.");
    }
  });
  const versions = array(
    source.versions ?? (version === 1 ? [] : undefined),
  ).map((value) => {
    const row = record(value);
    return {
      ...reference(row),
      id: id(row.id),
      sequence: time(row.sequence),
      createdAt: time(row.createdAt),
      kind: choice(row.kind, [
        "automatic",
        "manual",
        "restored",
        "before-restore",
      ]),
      document: document(row.document),
      restoredFrom: optional(row.restoredFrom, id),
    };
  });
  const lifecycle = array(
    source.lifecycle ?? (version === 1 ? [] : undefined),
  ).map((value) => {
    const row = record(value);
    return {
      ...reference(row),
      locationWorkspaceId: id(
        row.locationWorkspaceId ??
          (version === 1 ? row.workspaceId : undefined),
      ),
      operationId: id(row.operationId),
      generation: time(row.generation),
      state: choice(row.state, ["active", "trashed", "deleted"]),
      changedAt: time(row.changedAt),
    };
  });
  if (version === 1) {
    const marked = new Set(lifecycle.map(({ noteId }) => noteId));
    for (const note of notes) {
      if (note.trashedAt !== undefined && !marked.has(note.noteId))
        lifecycle.push({
          ...reference(note),
          locationWorkspaceId: note.locationWorkspaceId,
          operationId: crypto.randomUUID(),
          generation: 1,
          changedAt: time(note.trashedAt),
          state: "trashed",
        });
    }
  }
  if (payloads.size) invalid("The backup contains unused binary entries.");
  return {
    workspaces,
    notes,
    updates,
    items,
    blobs,
    versions,
    lifecycle,
    activity:
      version >= 6 && source.activity !== undefined
        ? decodeActivity(source.activity)
        : undefined,
    timing:
      version >= 4 && source.timing !== undefined
        ? decodeTiming(source.timing)
        : undefined,
  } as PortableWorkspace;
}

const key = (...values: string[]) => values.join("/");
function unique<T>(rows: readonly T[], getKey: (value: T) => string) {
  const result = new Map<string, T>();
  for (const row of rows) {
    const id = getKey(row);
    if (result.has(id)) invalid("The backup contains duplicate identifiers.");
    result.set(id, row);
  }
  return result;
}

function validateRelationships(data: PortableWorkspace) {
  const { timing, activity, ...collections } = data;
  const timingRows =
    timing?.history.reduce(
      (count, row) => count + 1 + row.transitions.length,
      1,
    ) ?? 0;
  if (
    Object.values(collections).reduce(
      (count, rows) => count + rows.length,
      timingRows + (activity?.events.length ?? 0),
    ) > portableRowLimit
  )
    invalid("The backup contains too many records.");
  const workspaces = unique(data.workspaces, ({ workspace }) => workspace.id);
  if (data.workspaces.filter(({ personal }) => personal).length !== 1)
    invalid("The backup must contain exactly one personal workspace.");
  if (data.workspaces.some(({ workspace }) => !isWorkspaceVisible(workspace)))
    invalid("Unlock all local workspaces before making a complete backup.");
  const notes = unique(data.notes, ({ noteId }) => noteId);
  if (timing) unique(timing.history, ({ id }) => id);
  const containers = new Map<string, Collection[]>();
  const markers = unique(data.lifecycle, ({ noteId }) => noteId);
  const files = unique(data.blobs, ({ workspaceId, id }) =>
    key(workspaceId, id),
  );
  unique(data.items, ({ workspaceId, item }) => key(workspaceId, item.id));
  const itemsByKind = new Map(
    data.items.map(
      ({ workspaceId, item }) =>
        [key(workspaceId, item.kind, item.id), item] as const,
    ),
  );
  const reviewEvents = new Set<string>();
  const planningEvents = new Map(
    activity?.events.map((event) => [event.id, event]),
  );
  for (const { workspaceId, item } of data.items) {
    if (item.kind === "learning") {
      checkLearning(item);
      for (const review of item.reviews) {
        const id = "review:" + workspaceId + ":" + review.id,
          event = planningEvents.get(id);
        if (
          event?.source !== "review" ||
          event.at !== review.at ||
          event.day !== activityDay(event.at, event.zone)
        )
          invalid("Review history and activity disagree.");
        reviewEvents.add(id);
      }
    }
    if (item.kind === "academic" && "parentId" in item) {
      const parent = itemsByKind.get(
        key(workspaceId, "academic", item.parentId),
      );
      if (
        parent?.kind !== "academic" ||
        parent.type !== academicParent[item.type]
      )
        invalid("An academic record is missing its parent.");
      if (item.type === "revision") {
        for (const id of item.topicIds) {
          const topic = itemsByKind.get(key(workspaceId, "academic", id));
          if (
            topic?.kind !== "academic" ||
            topic.type !== "topic" ||
            topic.parentId !== item.parentId
          )
            invalid("A revision plan is missing a syllabus topic.");
        }
      }
    }
    if (item.kind === "habit-entry") {
      const habit = itemsByKind.get(key(workspaceId, "habit", item.habitId));
      if (
        habit?.kind !== "habit" ||
        habitOccurrence(habit, item.day)?.period !== item.period ||
        habitEntryId(habit.id, item.period) !== item.id
      )
        invalid("A backup habit entry does not match its schedule.");
      const event = planningEvents.get(
        planningActivityId("habit", workspaceId, item.id),
      );
      if (
        item.state === "completed"
          ? event?.at !== item.at ||
            event.day !== item.day ||
            event.zone !== habit.zone
          : event !== undefined
      )
        invalid("A backup habit entry does not match its activity.");
    }
    if (item.kind === "milestone") {
      if (!itemsByKind.has(key(workspaceId, item.planKind, item.planId)))
        invalid("A backup milestone is missing its plan.");
      const event = planningEvents.get(
        planningActivityId("milestone", workspaceId, item.id),
      );
      if (
        item.completedAt === undefined
          ? event !== undefined
          : event?.at !== item.completedAt ||
            event.day !== activityDay(event.at, event.zone)
      )
        invalid("A backup milestone does not match its activity.");
    }
  }
  unique(data.versions, ({ noteId, id }) => key(noteId, id));
  unique(data.versions, ({ noteId, sequence }) =>
    key(noteId, String(sequence)),
  );
  unique(data.updates, ({ ref, updateId }) => key(ref.noteId, updateId));
  unique(
    data.notes.filter(({ dailyDate }) => dailyDate),
    ({ workspaceId, dailyDate }) => key(workspaceId, dailyDate!),
  );

  function requireWorkspace(id: string) {
    if (!workspaces.has(id))
      invalid("A backup record references a missing workspace.");
  }
  function requireNote(workspaceId: string, id: string) {
    const note = notes.get(id);
    if (!note || note.workspaceId !== workspaceId)
      invalid("A backup record references a missing note.");
    return note;
  }
  for (const { workspaceId, item } of data.items) {
    requireWorkspace(workspaceId);
    if (item.kind === "notebook" || item.kind === "folder") {
      const group = containers.get(workspaceId) ?? [];
      group.push(item);
      containers.set(workspaceId, group);
    }
    if (item.kind === "attachment") {
      requireNote(workspaceId, item.noteId);
      if (!files.has(key(workspaceId, item.blobId)))
        invalid("A backup attachment is missing its bytes.");
    }
  }
  const tasks = new Map(
    data.items.flatMap(({ workspaceId, item }) =>
      item.kind === "task" ? [[key(workspaceId, item.id), item] as const] : [],
    ),
  );
  if (activity) {
    unique(activity.events, ({ id }) => id);
    const sessions = new Set(
      timing?.history
        .filter(
          ({ kind, outcome }) => kind === "focus" && outcome === "completed",
        )
        .map(({ id }) => id),
    );
    for (const event of activity.events) {
      if (event.source === "review" && !reviewEvents.has(event.id))
        invalid("Missing flashcard review.");
      if (event.source === "focus" && !sessions.has(event.reference!))
        invalid("A backup activity is missing its focus session.");
      if (event.source === "note")
        requireNote(event.workspaceId!, event.reference!);
      if (
        (event.source === "habit" || event.source === "milestone") &&
        !itemsByKind.has(
          key(
            event.workspaceId!,
            event.source === "habit" ? "habit-entry" : "milestone",
            event.reference!,
          ),
        )
      )
        invalid("A backup planning activity is missing its source.");
      if (event.source === "task" && !tasks.has(event.reference!))
        invalid("A backup activity is missing its task.");
    }
  }
  const checkedTasks = new Set<string>();
  for (const [taskKey, task] of tasks) {
    if (!("status" in task) || !task.parentId) continue;
    const workspace = taskKey.slice(0, taskKey.indexOf("/"));
    const chain = new Set([taskKey]);
    let parent = task.parentId;
    while (parent) {
      const parentKey = key(workspace, parent);
      if (checkedTasks.has(parentKey)) break;
      if (chain.has(parentKey)) invalid("The backup contains a task cycle.");
      const entry = tasks.get(parentKey);
      if (!entry) invalid("A backup task is missing its parent.");
      chain.add(parentKey);
      if (!("status" in entry) || !entry.parentId) break;
      parent = entry.parentId;
    }
    for (const visited of chain) checkedTasks.add(visited);
  }
  const permitted = new Map(
    [...containers].map(([id, values]) => {
      const allowed = searchableCollections(values);
      if (allowed.size !== values.length)
        invalid(
          "The backup contains locked folders or invalid folder relationships.",
        );
      return [id, allowed] as const;
    }),
  );
  const hasJournal = new Set<string>();
  for (const { ref } of data.updates) {
    requireNote(ref.workspaceId, ref.noteId);
    hasJournal.add(ref.noteId);
  }
  for (const note of data.notes) {
    const location = note.locationWorkspaceId ?? note.workspaceId;
    requireWorkspace(note.workspaceId);
    requireWorkspace(location);
    if (!isNoteVisible(note, permitted.get(location) ?? new Set()))
      invalid("The backup contains locked notes or invalid note locations.");
    if (!hasJournal.has(note.noteId))
      invalid("A backup note is missing its document.");
    const marker = markers.get(note.noteId);
    if (note.trashedAt !== undefined && marker?.state !== "trashed")
      invalid("A trashed note is missing its lifecycle marker.");
    if (note.trashedAt === undefined && marker && marker.state !== "active")
      invalid("An active note conflicts with its deletion marker.");
  }
  for (const version of data.versions)
    requireNote(version.workspaceId, version.noteId);
  for (const blob of data.blobs) requireWorkspace(blob.workspaceId);
  for (const marker of data.lifecycle) {
    requireWorkspace(marker.workspaceId);
    requireWorkspace(marker.locationWorkspaceId);
    if (marker.generation < 1)
      invalid("A deletion marker has an invalid generation.");
    if (marker.state === "deleted") {
      if (notes.has(marker.noteId))
        invalid("A backup attempts to restore a permanently deleted note.");
    } else requireNote(marker.workspaceId, marker.noteId);
  }
}

function validateJournals(data: PortableWorkspace) {
  const groups = new Map<string, Uint8Array[]>();
  for (const { ref, bytes } of data.updates) {
    const updates = groups.get(ref.noteId) ?? [];
    updates.push(bytes);
    groups.set(ref.noteId, updates);
  }
  for (const updates of groups.values()) {
    const doc = new Y.Doc();
    try {
      for (const update of updates) Y.applyUpdate(doc, update);
      if (doc.store.pendingStructs || doc.store.pendingDs)
        invalid("A backup note contains an incomplete document journal.");
    } finally {
      doc.destroy();
    }
  }
}

export async function readWorkspaceArchive(file: Blob) {
  if (file.size > maxArchiveSize) invalid("Choose a backup up to 64 MiB.");
  const archive = record(JSON.parse(await file.text()) as unknown);
  const version = archive.version;
  if (
    archive.format !== format ||
    (version !== 1 &&
      version !== 2 &&
      version !== 3 &&
      version !== 4 &&
      version !== 5 &&
      version !== 6 &&
      version !== 7 &&
      version !== 8 &&
      version !== formatVersion)
  )
    invalid("This workspace backup format is unsupported.");
  const entries = array(archive.entries).map(record);
  unique(entries, ({ path }) => text(path));
  const payloads = new Map<string, Uint8Array>();
  for (const { path, sha256, data } of entries) {
    const name = text(path);
    if (!pathPattern.test(name))
      invalid("The archive contains an invalid entry path.");
    if (
      typeof data !== "string" ||
      data.length > 4 * Math.ceil(maxEntrySize / 3) ||
      typeof sha256 !== "string" ||
      !/^[a-f0-9]{64}$/.test(sha256)
    )
      invalid("A backup entry exceeds its limit or has an invalid checksum.");
    const binary = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
    if (binary.length > maxEntrySize || (await digest(binary)) !== sha256)
      invalid("Backup integrity verification failed.");
    payloads.set(name, binary);
  }
  const metadata = payloads.get("metadata.json");
  if (!metadata) invalid("The backup metadata is missing.");
  payloads.delete("metadata.json");
  const source: unknown = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(metadata),
  );
  const snapshot = decodeMetadata(source, payloads, version);
  validateRelationships(snapshot);
  validateJournals(snapshot);
  return snapshot;
}
