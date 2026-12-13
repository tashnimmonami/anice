import type { ActivityEvent } from "../../domain/activity";
import { useEffect, useState } from "react";
import { normalizeCountdown } from "../../domain/countdowns";
import { normalizeTask } from "../../domain/tasks";
import type { Countdown } from "../../domain/countdowns";
import type { TaskRecord } from "../../domain/tasks";
import type {
  LocalWorkspace,
  NoteRecord,
  WorkspaceId,
  WorkspaceItem,
} from "../../domain/workspace";
import {
  isNoteVisible,
  isWorkspaceVisible,
  searchableCollections,
  type Collection,
} from "../../domain/workspaceAccess";
import { getLocalNotes } from "../local-notes/localNotes";
import { preferredWorkspace } from "../local-notes/organization";

export type DashboardData = {
  workspace: LocalWorkspace;
  workspaces: LocalWorkspace[];
  notes: readonly NoteRecord[];
  items: readonly WorkspaceItem[];
  planningActivity: readonly ActivityEvent[];
  tasks: readonly TaskRecord[];
  countdowns: readonly Countdown[];
};

type DashboardWorkspace =
  | { state: "loading"; workspaces?: LocalWorkspace[] }
  | { state: "unavailable" }
  | { state: "error" }
  | { state: "ready"; data: DashboardData };

export function useDashboardWorkspace(
  requested: WorkspaceId | undefined,
  attempt: number,
  active = true,
) {
  const [result, setResult] = useState<{
    request: WorkspaceId | undefined;
    attempt: number;
    value: DashboardWorkspace;
  }>();
  useEffect(() => {
    if (!active) return;
    const { storage } = getLocalNotes();
    let live = true;
    let sequence = 0;
    let updateTimer: number | undefined;
    async function load() {
      const current = ++sequence;
      const publish = (value: DashboardWorkspace) => {
        if (live && current === sequence)
          setResult({ request: requested, attempt, value });
      };
      try {
        const personal = await storage.openPersonalWorkspace();
        const workspaces = (await storage.listWorkspaces()).filter(
          isWorkspaceVisible,
        );
        const wanted = requested ?? preferredWorkspace() ?? personal.id;
        const workspace =
          workspaces.find(({ id }) => id === wanted) ??
          workspaces.find(({ id }) => id === personal.id) ??
          workspaces[0];
        if (!workspace) {
          publish({ state: "unavailable" });
          return;
        }
        const [items, notes, planningActivity] = await Promise.all([
          storage.listItems(workspace.id),
          storage.listNotes(workspace.id),
          storage.readPlanningActivity(workspace.id),
        ]);
        const permitted = searchableCollections(
          items.filter(
            (item): item is Collection =>
              item.kind === "folder" || item.kind === "notebook",
          ),
        );
        publish({
          state: "ready",
          data: {
            workspace,
            workspaces,
            items,
            planningActivity,
            notes: notes.filter(
              (note) =>
                note.trashedAt === undefined && isNoteVisible(note, permitted),
            ),
            tasks: items.flatMap((item) =>
              item.kind === "task" ? [normalizeTask(item)] : [],
            ),
            countdowns: items.flatMap((item) =>
              item.kind === "countdown" ? [normalizeCountdown(item)] : [],
            ),
          },
        });
      } catch {
        publish({ state: "error" });
      }
    }
    const unsubscribe = storage.subscribe((change) => {
      if (change === "history" || change === "timing") return;
      window.clearTimeout(updateTimer);
      updateTimer = window.setTimeout(
        () => void load(),
        change === "updates" ? 150 : 0,
      );
    });
    const refresh = () => {
      if (!document.hidden) void load();
    };
    void load();
    const interval = window.setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      live = false;
      unsubscribe();
      window.clearTimeout(updateTimer);
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [requested, attempt, active]);

  return result && result.request === requested && result.attempt === attempt
    ? result.value
    : {
        state: "loading" as const,
        workspaces:
          result?.value.state === "ready"
            ? result.value.data.workspaces
            : undefined,
      };
}
