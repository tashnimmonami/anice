import type { NoteId, WorkspaceItem } from "../../domain/workspace";

export type GraphConnection = "explicit" | "ai-suggested" | "learning";
export type GraphMode = "local" | "global";

export interface GraphNote {
  id: NoteId;
  title: string;
  tags: string[];
  links: readonly NoteId[];
  modifiedAt: number;
}

export interface GraphNode extends Omit<GraphNote, "links"> {
  subjects: string[];
  projects: string[];
}

export interface GraphEdge {
  id: string;
  source: NoteId;
  target: NoteId;
  connection: GraphConnection;
}

export interface GraphPosition {
  x: number;
  y: number;
}

const canonical = (value: string) =>
  value.normalize("NFKC").trim().toLocaleLowerCase();
const byTitle = (a: GraphNode, b: GraphNode) =>
  a.title.localeCompare(b.title) || a.id.localeCompare(b.id);

export function buildGraph(
  notes: readonly GraphNote[],
  items: readonly WorkspaceItem[],
) {
  const subjects = new Map<string, string>();
  const projects = new Map<string, string>();
  const nodes = new Map(
    notes.map(({ id, title, tags, modifiedAt }): [NoteId, GraphNode] => [
      id,
      { id, title, tags, modifiedAt, subjects: [], projects: [] },
    ]),
  );
  function assignSubject(node: GraphNode, label: string) {
    const key = canonical(label);
    if (!key || node.subjects.includes(key)) return;
    if (!subjects.has(key)) subjects.set(key, label.trim());
    node.subjects.push(key);
  }

  for (const node of nodes.values()) {
    for (const tag of node.tags) {
      const subject = /^subject:\s*(.+)$/i.exec(tag.normalize("NFKC"))?.[1];
      if (subject) assignSubject(node, subject);
    }
  }
  const namedProjects = new Map(
    items.flatMap((item) =>
      item.kind === "project" ? [[item.id, item.name] as const] : [],
    ),
  );
  const taskNotes = new Map<string, GraphNode[]>();
  for (const item of items) {
    if (item.kind !== "task" || !("links" in item)) continue;
    const linkedNotes = item.links.flatMap(({ kind, id }) => {
      const node = kind === "note" ? nodes.get(id as NoteId) : undefined;
      return node ? [node] : [];
    });
    taskNotes.set(item.id, linkedNotes);
    for (const { kind, id } of item.links) {
      const project = kind === "project" ? namedProjects.get(id) : undefined;
      if (project === undefined || !linkedNotes.length) continue;
      projects.set(id, project);
      for (const note of linkedNotes) {
        if (!note.projects.includes(id)) note.projects.push(id);
      }
    }
  }
  for (const item of items) {
    if (
      item.kind !== "countdown" ||
      !("exam" in item) ||
      !item.exam ||
      item.archived
    )
      continue;
    for (const link of [item.linkedItem, item.exam.revisionPlan]) {
      if (!link) continue;
      if (link.kind === "task") {
        for (const note of taskNotes.get(link.id) ?? [])
          assignSubject(note, item.exam.subject);
      } else {
        const note = nodes.get(link.id as NoteId);
        if (note) assignSubject(note, item.exam.subject);
      }
    }
  }

  const adjacent = new Map<NoteId, Set<NoteId>>();
  const incoming = new Map<NoteId, Set<NoteId>>();
  const outgoing = new Map<NoteId, Set<NoteId>>();
  const add = (map: Map<NoteId, Set<NoteId>>, from: NoteId, to: NoteId) => {
    const values = map.get(from) ?? new Set<NoteId>();
    values.add(to);
    map.set(from, values);
  };
  const edges: GraphEdge[] = [];
  for (const source of notes) {
    // Backlinks are the incoming view of the same persisted directed links.
    for (const target of new Set(source.links)) {
      if (!nodes.has(target)) continue;
      add(outgoing, source.id, target);
      add(incoming, target, source.id);
      if (source.id !== target) {
        add(adjacent, source.id, target);
        add(adjacent, target, source.id);
      }
      edges.push({
        id: "link:" + source.id + ":" + target,
        source: source.id,
        target,
        connection: "explicit",
      });
    }
  }
  return { nodes, edges, adjacent, incoming, outgoing, subjects, projects };
}

export type WorkspaceGraph = ReturnType<typeof buildGraph>;

export function noteNeighborhood(
  graph: WorkspaceGraph,
  center: NoteId | undefined,
) {
  return center
    ? new Set([center, ...(graph.adjacent.get(center) ?? [])])
    : new Set<NoteId>();
}

export function graphMatches(node: GraphNode, query: string) {
  const needle = canonical(query);
  return (
    !needle ||
    [node.title, ...node.tags].some((text) => canonical(text).includes(needle))
  );
}

export function workspaceOrder(graph: WorkspaceGraph) {
  const ranked = [...graph.nodes.values()].sort(
    (a, b) =>
      (graph.adjacent.get(b.id)?.size ?? 0) -
        (graph.adjacent.get(a.id)?.size ?? 0) || byTitle(a, b),
  );
  const seen = new Set<NoteId>();
  const result: GraphNode[] = [];
  for (const start of ranked) {
    if (seen.has(start.id)) continue;
    seen.add(start.id);
    const queue = [start.id];
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i]!;
      const node = graph.nodes.get(current)!;
      result.push(node);
      for (const next of graph.adjacent.get(current) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
  }
  return result;
}

export function graphPositions(nodes: readonly GraphNode[], center?: NoteId) {
  const positions = new Map<NoteId, GraphPosition>();
  if (!center) {
    const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length)));
    nodes.forEach((node, index) =>
      positions.set(node.id, {
        x: (index % columns) * 145,
        y: Math.floor(index / columns) * 102,
      }),
    );
    return positions;
  }
  positions.set(center, { x: 0, y: 0 });
  const neighbors = nodes.filter(({ id }) => id !== center);
  let offset = 0;
  for (let ring = 1; offset < neighbors.length; ring++) {
    const count = Math.min(ring * 10, neighbors.length - offset);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 - Math.PI / 2;
      positions.set(neighbors[offset + i]!.id, {
        x: Math.cos(angle) * ring * 166,
        y: Math.sin(angle) * ring * 166,
      });
    }
    offset += count;
  }
  return positions;
}
