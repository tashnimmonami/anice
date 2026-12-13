import { describe, expect, it } from "vitest";
import type { NoteId, WorkspaceItem } from "../../domain/workspace";
import {
  buildGraph,
  graphMatches,
  graphPositions,
  noteNeighborhood,
  workspaceOrder,
  type GraphNote,
} from "./graphModel";

const id = (value: string) => value as NoteId;
function note(
  value: string,
  links: string[] = [],
  tags: string[] = [],
): GraphNote {
  return {
    id: id(value),
    title: value,
    links: links.map(id),
    tags,
    modifiedAt: 1,
  };
}

describe("knowledge graph", () => {
  it("uses only stable visible endpoints and projects each direction as one link", () => {
    const graph = buildGraph(
      [
        note("A", ["B", "B", "Missing"], ["terrain"]),
        note("B", ["A"]),
        note("C", ["A"]),
        note("Tagged", [], ["terrain"]),
      ],
      [],
    );
    expect(
      graph.edges.map(({ source, target, connection }) => [
        source,
        target,
        connection,
      ]),
    ).toEqual([
      ["A", "B", "explicit"],
      ["B", "A", "explicit"],
      ["C", "A", "explicit"],
    ]);
    expect([...graph.incoming.get(id("A"))!]).toEqual(["B", "C"]);
    expect(noteNeighborhood(graph, id("A"))).toEqual(new Set(["A", "B", "C"]));
    expect(graph.adjacent.has(id("Tagged"))).toBe(false);
    expect(JSON.stringify([...graph.nodes.values()])).not.toContain("Missing");
    expect(workspaceOrder(graph).map(({ id }) => id)).toEqual([
      "A",
      "B",
      "C",
      "Tagged",
    ]);
    expect(graphMatches(graph.nodes.get(id("A"))!, "TERRAIN")).toBe(true);
  });

  it("derives subjects and projects from stored associations without introducing edges", () => {
    const items = [
      { kind: "project", id: "survey", name: "Survey" },
      {
        kind: "task",
        id: "plan",
        links: [
          { kind: "project", id: "survey" },
          { kind: "note", id: "B" },
        ],
      },
      {
        kind: "countdown",
        id: "exam",
        archived: false,
        exam: {
          subject: "Biology",
          revisionPlan: { kind: "task", id: "plan" },
        },
      },
    ] as WorkspaceItem[];
    const graph = buildGraph(
      [note("A", [], ["subject:biology"]), note("B")],
      items,
    );
    expect(graph.edges).toEqual([]);
    expect(graph.subjects.get("biology")).toBeTruthy();
    expect(graph.nodes.get(id("B"))).toMatchObject({
      subjects: ["biology"],
      projects: ["survey"],
    });
    expect(
      graphPositions([...graph.nodes.values()], id("A")).get(id("A")),
    ).toEqual({ x: 0, y: 0 });
  });
});
