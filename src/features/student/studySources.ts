import { useEffect, useState } from "react";
import { displayMoment, localZone, taskStatusLabels } from "../../domain/tasks";
import { countdownStatus } from "../../domain/countdowns";
import { timerDigits } from "../../domain/timing";
import { normalizePlan, planHref, planProgress } from "../../domain/planning";
import type { StudyLink } from "../../domain/student";
import type { NoteRef } from "../../domain/workspace";
import {
  searchableCollections,
  type Collection,
} from "../../domain/workspaceAccess";
import { systemClock } from "../../platform/clock";
import {
  getLocalNotes,
  readCommittedNoteSummary,
} from "../local-notes/localNotes";
import { noteHref } from "../local-notes/organization";
import type { DashboardData } from "../overview/useDashboardWorkspace";
import { useTiming } from "../timing/TimingRuntime";

export const studyLabels: Record<StudyLink["type"], string> = {
  notebook: "Notebook",
  lecture: "Lecture note",
  assignment: "Assignment",
  examination: "Examination",
  "deadline-task": "Academic deadline (task)",
  "deadline-countdown": "Academic deadline (countdown)",
  focus: "Completed focus session",
  goal: "Learning goal",
  roadmap: "Learning roadmap",
};

export type StudySource = {
  link: StudyLink;
  title: string;
  href: string;
  detail?: string;
};
export const studyKey = (link: StudyLink) => link.type + ":" + link.id;

export function useStudySources(data: DashboardData, active: boolean) {
  const { workspace, items, notes, tasks, countdowns } = data;
  const [titles, setTitles] = useState(new Map<string, string>());
  const timing = useTiming();
  const refs = JSON.stringify(
    notes.map(({ workspaceId, noteId, modifiedAt }) => ({
      workspaceId,
      noteId,
      modifiedAt,
    })),
  );
  useEffect(() => {
    if (!active) return;
    const { storage } = getLocalNotes();
    let live = true;
    void Promise.all(
      (JSON.parse(refs) as NoteRef[]).map(async (ref) => {
        try {
          return [
            ref.noteId,
            (await readCommittedNoteSummary(storage, ref)).title,
          ] as const;
        } catch {
          return [ref.noteId, "Untitled note"] as const;
        }
      }),
    ).then((pairs) => {
      if (live) setTitles(new Map(pairs));
    });
    return () => {
      live = false;
    };
  }, [refs, active]);
  if (!active) return [];
  const href = (path: string, params: Record<string, string>) =>
    path + "?" + new URLSearchParams({ workspace: workspace.id, ...params });
  const visible = searchableCollections(
    items.filter(
      (item): item is Collection =>
        item.kind === "folder" || item.kind === "notebook",
    ),
  );
  const sources: StudySource[] = notes.map(({ noteId }) => ({
    link: { type: "lecture", id: noteId },
    title: titles.get(noteId) ?? "Loading note title…",
    href: noteHref(noteId),
  }));
  for (const record of items) {
    if (record.kind === "notebook" && visible.has(record.id))
      sources.push({
        link: { type: "notebook", id: record.id },
        title: record.name,
        href: href("/notes", { collection: "container:" + record.id }),
      });
    if (record.kind === "goal" || record.kind === "roadmap") {
      const plan = normalizePlan(record);
      const progress = planProgress(plan, items);
      sources.push({
        link: { type: record.kind, id: record.id },
        title: record.name,
        href: planHref(workspace.id, plan),
        detail: progress.total
          ? progress.done + " of " + progress.total + " complete"
          : "No milestones defined",
      });
    }
  }
  for (const task of tasks) {
    const schedule = [
      task.deadline && "Deadline " + task.deadline,
      task.due &&
        "Due " +
          (task.due.kind === "date"
            ? task.due.date
            : displayMoment(task.due, localZone())),
    ].filter(Boolean);
    const source = {
      title: task.title,
      href: href("/tasks", { task: task.id }),
      detail: [taskStatusLabels[task.status], ...schedule].join(" · "),
    };
    sources.push({ ...source, link: { type: "assignment", id: task.id } });
    sources.push({ ...source, link: { type: "deadline-task", id: task.id } });
  }
  for (const countdown of countdowns) {
    const when =
      countdown.target.kind === "date"
        ? countdown.target.date + " (" + countdown.target.zone + ")"
        : displayMoment(countdown.target, countdown.target.zone);
    const source = {
      title: countdown.name,
      href: href("/tasks", { target: "countdown:" + countdown.id }),
      detail: [
        when,
        countdown.archived
          ? "Archived"
          : countdownStatus(
              countdown.target,
              countdown.completed,
              systemClock.wallTimeMs(),
            ),
      ].join(" · "),
    };
    if (countdown.category === "exam")
      sources.push({
        ...source,
        link: { type: "examination", id: countdown.id },
      });
    sources.push({
      ...source,
      link: { type: "deadline-countdown", id: countdown.id },
    });
  }
  for (const session of timing.snapshot?.history ?? []) {
    if (session.kind === "focus" && session.outcome === "completed")
      sources.push({
        link: { type: "focus", id: session.id },
        title: session.goal || "Focus session",
        href: "/timing?session=" + encodeURIComponent(session.id),
        detail:
          new Date(session.endedAt).toLocaleString() +
          " · " +
          timerDigits(session.elapsedMs),
      });
  }
  return sources;
}
