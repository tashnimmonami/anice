import type { WorkspaceId } from "../../domain/workspace";
import type { SearchPort, StoragePort } from "../../platform/ports";
import {
  collections,
  isNoteSearchable,
  isWorkspaceSearchable,
  noteHref,
  noteTags,
  searchableCollections,
} from "./organization";
import { getLocalNotes, readCommittedNoteSummary } from "./localNotes";
import { SearchIndex, type SearchDocument } from "./searchIndex";

class WorkspaceSearch implements SearchPort {
  private revision = 0;
  private readonly indexes = new Map<
    WorkspaceId,
    { revision: number; index: Promise<SearchIndex> }
  >();
  private readonly listeners = new Set<() => void>();

  constructor(private readonly storage: StoragePort) {
    storage.subscribe((change) => {
      if (change !== "history" && change !== "timing") this.invalidate();
    });
    window.addEventListener("focus", () => this.invalidate());
  }

  private invalidate() {
    this.revision++;
    this.listeners.forEach((listener) => listener());
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private async build(workspaceId: WorkspaceId) {
    const workspaces = await this.storage.listWorkspaces();
    if (!isWorkspaceSearchable(workspaces.find(({ id }) => id === workspaceId)))
      return new SearchIndex([]);
    const [items, notes] = await Promise.all([
      this.storage.listItems(workspaceId),
      this.storage.listNotes(workspaceId),
    ]);
    const folders = collections(items);
    const allowed = searchableCollections(folders);
    const byId = new Map(
      folders
        .filter(({ id }) => allowed.has(id))
        .map((item) => [item.id, item]),
    );
    const documents: SearchDocument[] = [...byId.values()].map((item) => ({
      id: item.id,
      kind: item.kind,
      title: item.name,
      excerpt: item.kind === "notebook" ? "Notebook" : "Folder",
      href:
        "/notes?" +
        new URLSearchParams({
          workspace: workspaceId,
          collection: "container:" + item.id,
        }),
      fields: [{ text: item.name, weight: 11 }],
    }));
    await Promise.all(
      notes
        .filter((note) => isNoteSearchable(note, allowed))
        .map(async (note) => {
          const summary = await readCommittedNoteSummary(this.storage, note);
          const ancestors: string[] = [];
          let folder = note.containerId
            ? byId.get(note.containerId)
            : undefined;
          while (folder) {
            ancestors.push(folder.name);
            folder =
              folder.kind === "folder" && folder.parentId
                ? byId.get(folder.parentId)
                : undefined;
          }
          documents.push({
            id: note.noteId,
            kind: "note",
            title: summary.title,
            excerpt: summary.excerpt,
            href: noteHref(note.noteId),
            fields: [
              { text: summary.title, weight: 15 },
              { text: noteTags(note, summary).join(" "), weight: 11 },
              { text: ancestors.join(" "), weight: 6 },
              { text: summary.body, weight: 4 },
            ],
          });
        }),
    );
    return new SearchIndex(documents);
  }

  private index(workspace: WorkspaceId) {
    const cached = this.indexes.get(workspace);
    if (cached?.revision === this.revision) return cached.index;
    const pending = this.build(workspace);
    this.indexes.set(workspace, { revision: this.revision, index: pending });
    void pending.catch(() => {
      if (this.indexes.get(workspace)?.index === pending)
        this.indexes.delete(workspace);
    });
    return pending;
  }

  async query(workspace: WorkspaceId, text: string) {
    let revision = this.revision;
    let index = await this.index(workspace);
    while (revision !== this.revision) {
      revision = this.revision;
      index = await this.index(workspace);
    }
    return index.query(text);
  }

  async rebuild(workspace: WorkspaceId) {
    this.indexes.delete(workspace);
    await this.index(workspace);
  }
}

let search: WorkspaceSearch | undefined;
export function getWorkspaceSearch() {
  search ??= new WorkspaceSearch(getLocalNotes().storage);
  return search;
}
