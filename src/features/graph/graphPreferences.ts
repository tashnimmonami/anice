import type { NoteId } from "../../domain/workspace";
import type { GraphPosition } from "./graphModel";

export const graphPositionKey = (scope: string) =>
  "anice.graph.positions.v1:" + scope;
const maxCoordinates = 1_000_000;

export function readGraphPositions(scope: string): Map<NoteId, GraphPosition> {
  const raw = localStorage.getItem(graphPositionKey(scope));
  const value: unknown = raw === null ? [] : JSON.parse(raw);
  if (!Array.isArray(value))
    throw new Error("Saved graph positions are invalid.");
  const entries = new Map<NoteId, GraphPosition>();
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== 3) continue;
    const [id, x, y] = row as [unknown, unknown, unknown];
    if (
      typeof id === "string" &&
      /^[a-z0-9-]{1,100}$/i.test(id) &&
      typeof x === "number" &&
      Math.abs(x) <= maxCoordinates &&
      typeof y === "number" &&
      Math.abs(y) <= maxCoordinates
    )
      entries.set(id as NoteId, { x, y });
  }
  return entries;
}

export function saveGraphPosition(
  scope: string,
  id: NoteId,
  { x, y }: GraphPosition,
) {
  const positions = readGraphPositions(scope);
  positions.delete(id);
  positions.set(id, { x, y });
  localStorage.setItem(
    graphPositionKey(scope),
    JSON.stringify(
      [...positions].slice(-1000).map(([id, { x, y }]) => [id, x, y]),
    ),
  );
}

export function firstTag(tags: readonly string[]) {
  return [...tags].sort()[0];
}

export function tagColor(tag: string | undefined) {
  if (!tag) return 0;
  let hash = 0;
  for (const char of tag)
    hash = (Math.imul(hash, 31) + (char.codePointAt(0) ?? 0)) >>> 0;
  return (hash % 6) + 1;
}
