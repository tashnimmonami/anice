import { useEffect, useState } from "react";
import type { LocalWorkspace } from "../../domain/workspace";
import { isWorkspaceVisible } from "../../domain/workspaceAccess";
import { getLocalNotes, summarizeNoteUpdates } from "../local-notes/localNotes";
import {
  noteTags,
  noteWorkspace,
  preferredWorkspace,
} from "../local-notes/organization";
import { buildGraph, type GraphNote, type WorkspaceGraph } from "./graphModel";

type GraphResult =
  | { status: "loading" | "unavailable" | "error" }
  | {
      status: "ready";
      graph: WorkspaceGraph;
      workspace: LocalWorkspace;
      workspaces: LocalWorkspace[];
    };

export function useGraph(
  requested: string | null,
  focus: string | null,
  retry: number,
) {
  const [result, setResult] = useState<{
    requested: string | null;
    focus: string | null;
    retry: number;
    value: GraphResult;
  }>();
  useEffect(() => {
    const { storage } = getLocalNotes();
    let active = true;
    let running: AbortController | undefined;
    let timer: number | undefined;
    function publish(value: GraphResult) {
      if (active) setResult({ requested, focus, retry, value });
    }
    async function read() {
      running?.abort();
      const controller = new AbortController();
      running = controller;
      try {
        const personal = await storage.openPersonalWorkspace();
        const workspaces = (await storage.listWorkspaces()).filter(
          isWorkspaceVisible,
        );
        const current = focus
          ? (await storage.listAllNotes()).find(
              (note) => note.noteId === focus && note.trashedAt === undefined,
            )
          : undefined;
        const wanted = focus
          ? current && noteWorkspace(current)
          : (requested ?? preferredWorkspace());
        const workspace =
          workspaces.find(({ id }) => id === wanted) ??
          (!focus && !requested
            ? (workspaces.find(({ id }) => id === personal.id) ?? workspaces[0])
            : undefined);
        controller.signal.throwIfAborted();
        if (!workspace) {
          publish({ status: "unavailable" });
          return;
        }
        const snapshot = await storage.readWorkspaceNoteProjection(
          workspace.id,
          (note, updates): GraphNote => {
            const summary = summarizeNoteUpdates(updates);
            return {
              id: note.noteId,
              title: summary.title,
              tags: noteTags(note, summary),
              links: summary.links,
              modifiedAt: note.modifiedAt ?? note.createdAt,
            };
          },
          controller.signal,
        );
        controller.signal.throwIfAborted();
        if (focus && !snapshot.notes.some(({ id }) => id === focus)) {
          publish({ status: "unavailable" });
          return;
        }
        publish({
          status: "ready",
          workspace,
          workspaces,
          graph: buildGraph(snapshot.notes, snapshot.items),
        });
      } catch {
        if (!controller.signal.aborted) publish({ status: "error" });
      }
    }
    const refresh = () => {
      if (document.hidden) return;
      // Revalidate authorization before displaying a graph after returning.
      publish({ status: "loading" });
      void read();
    };
    void read();
    const unsubscribe = storage.subscribe((change) => {
      if (change === "history" || change === "timing" || change === "activity")
        return;
      running?.abort();
      window.clearTimeout(timer);
      if (change !== "updates") publish({ status: "loading" });
      timer = window.setTimeout(
        () => void read(),
        change === "updates" ? 220 : 0,
      );
    });
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      running?.abort();
      unsubscribe();
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [requested, focus, retry]);

  return result &&
    result.requested === requested &&
    result.focus === focus &&
    result.retry === retry
    ? result.value
    : ({ status: "loading" } as const);
}
