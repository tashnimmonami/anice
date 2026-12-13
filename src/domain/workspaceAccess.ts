import type {
  ContainerId,
  LocalWorkspace,
  NoteRecord,
  WorkspaceItem,
} from "./workspace";

export type Collection = Extract<
  WorkspaceItem,
  { kind: "notebook" | "folder" }
>;

export function isWorkspaceVisible(workspace: LocalWorkspace | undefined) {
  return (
    workspace !== undefined &&
    (workspace.vaultState === undefined || workspace.vaultState === "unlocked")
  );
}

export function searchableCollections(items: readonly Collection[]) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const allowed = new Set<ContainerId>();
  for (const item of items) {
    const seen = new Set<ContainerId>();
    let current: Collection | undefined = item;
    while (
      current &&
      !seen.has(current.id) &&
      (current.vaultState === undefined || current.vaultState === "unlocked")
    ) {
      seen.add(current.id);
      if (current.kind !== "folder" || !current.parentId) {
        allowed.add(item.id);
        break;
      }
      current = byId.get(current.parentId);
    }
  }
  return allowed;
}

export function isNoteVisible(
  note: NoteRecord,
  allowed: ReadonlySet<ContainerId>,
) {
  return (
    (note.vaultState === undefined || note.vaultState === "unlocked") &&
    (!note.containerId || allowed.has(note.containerId))
  );
}
