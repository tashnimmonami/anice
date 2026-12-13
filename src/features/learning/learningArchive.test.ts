import { it, expect } from "vitest";
import { emptyLearning, schedule, type Learning } from "../../domain/learning";
import type { PortableWorkspace } from "../../domain/portableWorkspace";
import type { WorkspaceId } from "../../domain/workspace";
import {
  createWorkspaceArchive,
  readWorkspaceArchive,
} from "../local-notes/workspaceArchive";
it("round trips ratings, history, limits and matched heatmap entries through a complete archive", async () => {
  const workspaceId = "personal" as WorkspaceId,
    at = Date.parse("2026-12-13T00:01:00Z");
  const state: Learning = {
    ...structuredClone(emptyLearning),
    revision: 7,
    newLimit: 3,
    decks: [
      {
        id: "d",
        name: "Cities",
        subject: "",
        topic: "",
        exam: "",
        category: "",
        tags: "",
      },
    ],
    cards: [
      {
        id: "c",
        deck: "d",
        format: "Short answer",
        question: "Capital of Norway?",
        answer: "Oslo",
        alternatives: [],
        note: "",
        explanation: "",
      },
    ],
    sessions: [{ id: "s", at, answers: [{ card: "c", correct: true }] }],
  };
  const r = await schedule(state, "c", 3, at);
  state.reviews.push(r);
  const archive: PortableWorkspace = {
    workspaces: [{ personal: true, workspace: { id: workspaceId } }],
    items: [{ workspaceId, item: state }],
    notes: [],
    updates: [],
    versions: [],
    lifecycle: [],
    blobs: [],
    activity: {
      zone: "UTC",
      events: [
        {
          id: "review:personal:" + r.id,
          at,
          category: "flashcards",
          source: "review",
          reference: r.id,
          workspaceId,
          day: "2026-12-13",
          zone: "UTC",
          quantity: 1,
          revision: 1,
        },
      ],
    },
  };
  const saved = await readWorkspaceArchive(
    await createWorkspaceArchive(archive),
  );
  expect(saved.items[0]?.item).toEqual(state);
  expect(saved.activity?.events).toMatchObject(archive.activity!.events);
  archive.activity!.events = [];
  await expect(createWorkspaceArchive(archive)).rejects.toThrow("disagree");
});
