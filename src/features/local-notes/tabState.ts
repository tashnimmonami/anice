import type { DocumentUpdate, NoteRef } from "../../domain/workspace";

export function noteTabKey(ref: NoteRef, kind: "draft" | "position") {
  return "anice.note-" + kind + "-v1:" + ref.workspaceId + ":" + ref.noteId;
}

export function readTabState(key: string): unknown {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null") as unknown;
  } catch {
    return null;
  }
}

export function writeTabState(key: string, value: unknown) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function encode(bytes: Uint8Array) {
  const blocks: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    blocks.push(String.fromCharCode(...bytes.subarray(offset, offset + 16384)));
  }
  return btoa(blocks.join(""));
}

export function loadDraft(ref: NoteRef): DocumentUpdate[] {
  const value = readTabState(noteTabKey(ref, "draft"));
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (
      item === null ||
      typeof item !== "object" ||
      !("id" in item) ||
      !("data" in item) ||
      typeof item.id !== "string" ||
      typeof item.data !== "string"
    )
      return [];
    try {
      return [
        {
          ref,
          updateId: item.id,
          bytes: Uint8Array.from(atob(item.data), (char) => char.charCodeAt(0)),
        },
      ];
    } catch {
      return [];
    }
  });
}

export function checkpointDraft(
  ref: NoteRef,
  queue: readonly DocumentUpdate[],
) {
  const key = noteTabKey(ref, "draft");
  return writeTabState(
    key,
    queue.length
      ? queue.map(({ updateId, bytes }) => ({
          id: updateId,
          data: encode(bytes),
        }))
      : null,
  );
}
