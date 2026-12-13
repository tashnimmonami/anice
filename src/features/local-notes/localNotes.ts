import * as Y from "yjs";
import type {
  DocumentUpdate,
  NoteId,
  NoteRecord,
  NoteRef,
  NoteOrganization,
  WorkspaceId,
} from "../../domain/workspace";
import { noteBackupKey } from "../../domain/workspace";
import { IndexedDbWorkspace } from "../../platform/indexedDb";
import type { StoragePort } from "../../platform/ports";
import type { BackupPreferencesPort } from "../../platform/backupPreferences";

import {
  documentFormat,
  hasCompatibleBody,
  initializeBody,
  noteBody,
  noteLink,
} from "./noteSchema";
import { checkpointDraft, loadDraft } from "./tabState";
import { captureVersion, restoreVersion } from "./versionDocuments";

import {
  builtInTemplates,
  linkedNoteId,
  localDay,
  noteWorkspace,
  parseTags,
  type BuiltInTemplate,
  type NoteSummary,
} from "./organization";

const committedOrigin = Symbol("indexed-db");

export function storageMessage(error: unknown) {
  if (error instanceof DOMException) {
    if (error.name === "QuotaExceededError")
      return "Browser storage is full. Copy or export your draft, free space, and retry.";
    if (error.name === "VersionError")
      return "This browser has a newer workspace format. Open the latest app to use it.";
    if (error.name === "InvalidStateError")
      return "Storage is unavailable or another tab is blocking an upgrade. Close other workspace tabs and retry.";
    if (error.name === "NotFoundError") return "This note is unavailable.";
  }
  return "Workspace storage could not complete the operation. Try again.";
}

const warnBeforeUnload = (event: BeforeUnloadEvent) => {
  event.preventDefault();
  event.returnValue = true;
};

type NoteView = {
  title: string;
  pending: boolean;
  error: string;
  readError: string;
  revision: number;
  backedUpRevision?: number;
  compatible: boolean;
  recovered: boolean;
  checkpointed: boolean;
  historyError: string;
};

function summarizeNote(doc: Y.Doc): NoteSummary {
  const text: string[] = [];
  const tagText: string[] = [];
  const links = new Set<NoteId>();
  function collect(fragment: Y.XmlFragment, offerTags = true) {
    for (const node of fragment.toArray()) {
      if (node instanceof Y.XmlElement) {
        if (node.nodeName === "noteReference") {
          const id = node.getAttribute("targetId");
          const label = node.getAttribute("label");
          if (typeof id === "string" && /^[a-z0-9-]{1,100}$/i.test(id))
            links.add(id as NoteId);
          if (typeof label === "string") text.push(label);
        } else if (
          node.nodeName === "noteDiagram" ||
          node.nodeName === "noteEquation"
        ) {
          const source = node.getAttribute("source");
          if (typeof source === "string") text.push(source);
        } else {
          collect(node, offerTags && node.nodeName !== "codeBlock");
        }
      }
      if (!(node instanceof Y.XmlText)) continue;
      const deltas: {
        insert: unknown;
        attributes?: Record<string, { href?: unknown }>;
      }[] = node.toDelta();
      const part = deltas
        .map(({ insert }) => (typeof insert === "string" ? insert : ""))
        .join("");
      text.push(part);
      if (offerTags) tagText.push(part);
      for (const { attributes } of deltas) {
        for (const [mark, value] of Object.entries(attributes ?? {})) {
          if (mark !== "link" && !mark.startsWith("link--")) continue;
          const id =
            typeof value?.href === "string"
              ? linkedNoteId(noteLink(value.href) ?? "")
              : undefined;
          if (id) links.add(id);
        }
      }
    }
  }
  collect(doc.getXmlFragment(noteBody));
  const body = text.join(" ");
  const hashtags = parseTags(
    Array.from(
      tagText
        .join(" ")
        .matchAll(
          /(?:^|[^\p{L}\p{N}_/#])#([\p{L}\p{N}_][\p{L}\p{N}\p{M}_-]*)/gu,
        ),
      (match) => match[1] ?? "",
    ).join(","),
  );
  const title = doc.getMap("metadata").get("title");
  return {
    title: (typeof title === "string" && title.trim()) || "Untitled note",
    excerpt: body.trim().replace(/\s+/g, " ").slice(0, 180),
    body,
    hashtags,
    links: [...links],
  };
}

export function summarizeNoteUpdates(
  updates: readonly DocumentUpdate[],
  snapshot?: Uint8Array,
) {
  const doc = new Y.Doc();
  try {
    doc.transact(() => {
      if (snapshot) Y.applyUpdate(doc, snapshot);
      for (const { bytes } of updates) Y.applyUpdate(doc, bytes);
    });
    return summarizeNote(doc);
  } finally {
    doc.destroy();
  }
}

export async function readCommittedNoteSummary(
  storage: StoragePort,
  note: NoteRef,
) {
  const { snapshot, updates } = await storage.load(note);
  return summarizeNoteUpdates(updates, snapshot);
}

export class NoteSession {
  readonly doc = new Y.Doc();
  readonly ref: NoteRecord;
  private readonly metadata = this.doc.getMap<string>("metadata");
  private readonly listeners = new Set<() => void>();
  private readonly seen = new Set<string>();
  private readonly queue: DocumentUpdate[] = [];
  private saving = false;
  private refreshing?: Promise<void>;
  private historyTimer?: number;
  private summary?: { revision: number; value: NoteSummary };
  private view: NoteView = {
    title: "",
    pending: false,
    error: "",
    readError: "",
    revision: 0,
    compatible: true,
    recovered: false,
    checkpointed: true,
    historyError: "",
  };

  constructor(
    ref: NoteRecord,
    private readonly storage: StoragePort,
    private readonly onPending: (
      session: NoteSession,
      pending: boolean,
    ) => void,
  ) {
    this.ref = ref;
  }

  private get backupKey() {
    return noteBackupKey(this.ref.noteId);
  }

  async load() {
    await this.read();
    try {
      const saved = await this.storage.readRecord(
        this.ref.workspaceId,
        this.backupKey,
      );
      if (saved) {
        const current = new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            new Uint8Array(Y.encodeStateAsUpdate(this.doc)),
          ),
        );
        if (
          saved.length === current.length &&
          saved.every((byte, index) => byte === current[index])
        ) {
          this.publish({ backedUpRevision: this.view.revision });
        }
      }
    } catch {
      // The note remains usable if its optional backup receipt cannot be read.
    }
    const draft = loadDraft(this.ref).filter(({ updateId, bytes }) => {
      if (this.seen.has(updateId)) return false;
      try {
        Y.decodeUpdate(bytes);
        return true;
      } catch {
        return false;
      }
    });
    if (draft.length) {
      this.doc.transact(() => {
        for (const update of draft) Y.applyUpdate(this.doc, update.bytes);
      }, committedOrigin);
      for (const update of draft) this.seen.add(update.updateId);
      this.queue.push(...draft);
      this.publish({
        pending: true,
        recovered: true,
        compatible: hasCompatibleBody(this.doc),
        revision: this.view.revision + 1,
      });
      this.onPending(this, true);
    }
    this.checkpoint();
    this.doc.on("update", (bytes, origin: unknown) => {
      if (origin === committedOrigin) return;
      const update = { ref: this.ref, updateId: crypto.randomUUID(), bytes };
      this.queue.push(update);
      this.seen.add(update.updateId);
      if (this.doc.getMap("metadata").get("formatVersion") !== documentFormat) {
        this.doc.getMap("metadata").set("formatVersion", documentFormat);
      }
      this.publish({
        pending: true,
        revision: this.view.revision + 1,
        recovered: false,
      });
      this.onPending(this, true);
      this.checkpoint();
      if (!this.view.error) void this.flush();
    });
    if (draft.length) void this.flush();
  }

  private checkpoint() {
    const checkpointed = checkpointDraft(this.ref, this.queue);
    if (checkpointed !== this.view.checkpointed) this.publish({ checkpointed });
  }

  markIncompatible() {
    this.publish({ compatible: false });
  }

  private async read() {
    const { snapshot, updates } = await this.storage.load(this.ref);
    const fresh = updates.filter(({ updateId }) => !this.seen.has(updateId));
    if (!snapshot && fresh.length === 0) return;
    this.doc.transact(() => {
      if (snapshot) Y.applyUpdate(this.doc, snapshot);
      for (const update of fresh) Y.applyUpdate(this.doc, update.bytes);
    }, committedOrigin);
    fresh.forEach(({ updateId }) => this.seen.add(updateId));
    this.publish({
      compatible: hasCompatibleBody(this.doc),
      revision: this.view.revision + 1,
    });
  }

  refresh() {
    if (!this.refreshing) {
      this.refreshing = this.read()
        .then(() => {
          if (this.view.readError) this.publish({ readError: "" });
        })
        .catch((error: unknown) => {
          this.publish({ readError: storageMessage(error) });
          if (error instanceof DOMException && error.name === "VersionError")
            this.markIncompatible();
        })
        .finally(() => {
          this.refreshing = undefined;
        });
    }
    return this.refreshing;
  }

  setTitle(title: string) {
    if (this.view.compatible) this.metadata.set("title", title);
  }

  getSummary = (): NoteSummary => {
    if (this.summary?.revision === this.view.revision)
      return this.summary.value;
    const value = summarizeNote(this.doc);
    this.summary = { revision: this.view.revision, value };
    return value;
  };

  getSnapshot = () => this.view;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private publish(change: Partial<NoteView>) {
    const title = this.metadata.get("title");
    this.view = {
      ...this.view,
      title: typeof title === "string" ? title : "",
      ...change,
    };
    this.listeners.forEach((listener) => listener());
  }

  async flush() {
    if (this.saving || !this.view.compatible) return;
    window.clearTimeout(this.historyTimer);
    this.saving = true;
    if (this.view.error) this.publish({ error: "" });
    try {
      let update = this.queue[0];
      const edited = Boolean(update);
      while (update && this.view.compatible) {
        await this.storage.append(update);
        this.queue.shift();
        update = this.queue[0];
      }
      const pending = this.queue.length > 0;
      this.publish({ pending, error: "" });
      this.onPending(this, pending);
      if (edited && !pending) {
        this.historyTimer = window.setTimeout(() => {
          if (this.view.pending || !this.view.compatible) return;
          void this.storage
            .saveNoteVersion(this.ref, {
              kind: "automatic",
              capture: captureVersion,
            })
            .then(
              () => {
                if (this.view.historyError) this.publish({ historyError: "" });
              },
              (error: unknown) => {
                if (!(
                  error instanceof DOMException &&
                  error.name === "NotFoundError"
                ))
                  this.publish({
                    historyError: "An automatic version could not be saved.",
                  });
              },
            );
        }, 2500);
      }
    } catch (error) {
      this.publish({ error: storageMessage(error) });
    } finally {
      this.checkpoint();
      this.saving = false;
    }
  }

  listVersions() {
    return this.storage.listNoteVersions(this.ref);
  }

  subscribeToVersionChanges(listener: () => void) {
    return this.storage.subscribe(() => listener());
  }

  async saveVersion() {
    const saved = await this.storage.saveNoteVersion(this.ref, {
      kind: "manual",
      capture: captureVersion,
    });
    if (this.view.historyError) this.publish({ historyError: "" });
    return saved;
  }

  async restoreVersion(versionId: string) {
    await this.storage.saveNoteVersion(this.ref, {
      kind: "restore",
      versionId,
      restore: restoreVersion,
    });
    await this.refreshing;
    await this.refresh();
    if (this.view.historyError) this.publish({ historyError: "" });
  }

  backup() {
    const revision = this.view.revision;
    const bytes = new Uint8Array(Y.encodeStateAsUpdate(this.doc));
    return {
      file: new Blob([bytes], { type: "application/octet-stream" }),
      name: "note-" + this.ref.noteId + ".yjs",
      confirm: async () => {
        this.publish({ backedUpRevision: revision });
        try {
          const digest = new Uint8Array(
            await crypto.subtle.digest("SHA-256", bytes),
          );
          await this.storage.writeNoteBackupReceipt(this.ref, digest);
          return true;
        } catch {
          return false;
        }
      },
    };
  }
}

class LocalNotes {
  private readonly opened = new Map<NoteId, Promise<NoteSession>>();
  private readonly sessions = new Set<NoteSession>();
  private readonly pending = new Set<NoteSession>();

  constructor(readonly storage: StoragePort & BackupPreferencesPort) {
    storage.subscribe((change, remote) => {
      if (remote && change === "updates") this.refresh();
    });
    window.addEventListener("focus", () => this.refresh());
    // This also catches commits in browsers unavailable to BroadcastChannel.
    window.setInterval(() => {
      if (document.visibilityState === "visible") this.refresh();
    }, 4000);
  }

  private refresh() {
    this.sessions.forEach((session) => void session.refresh());
  }

  hasPendingEdits() {
    return this.pending.size > 0;
  }

  private onPending = (session: NoteSession, pending: boolean) => {
    if (pending) this.pending.add(session);
    else this.pending.delete(session);
    if (this.pending.size)
      window.addEventListener("beforeunload", warnBeforeUnload);
    else window.removeEventListener("beforeunload", warnBeforeUnload);
  };

  async create(
    workspaceId: WorkspaceId,
    options: {
      organization?: NoteOrganization;
      template?: BuiltInTemplate | Uint8Array;
      title?: string;
      dailyDate?: string;
      written?: boolean;
    } = {},
  ) {
    const ref = {
      ...options.organization,
      workspaceId,
      noteId: crypto.randomUUID() as NoteId,
      createdAt: Date.now(),
      dailyDate: options.dailyDate,
    };
    const initial = new Y.Doc();
    try {
      const template = options.template ?? "blank";
      if (typeof template !== "string") Y.applyUpdate(initial, template);
      const metadata = initial.getMap("metadata");
      if (typeof template === "string") {
        const preset = builtInTemplates[template];
        initializeBody(
          initial,
          preset.sections.length
            ? preset.sections.flatMap((label) => [
                {
                  type: "heading",
                  attrs: { level: 2 },
                  content: [{ type: "text", text: label }],
                },
                { type: "paragraph" },
              ])
            : [{ type: "paragraph" }],
        );
        metadata.set("title", options.title ?? preset.title);
        metadata.set("formatVersion", documentFormat);
      } else if (options.title) {
        metadata.set("title", options.title);
      }
      const bytes = Y.encodeStateAsUpdate(initial);
      return await this.storage.createNote(
        ref,
        {
          ref,
          updateId: crypto.randomUUID(),
          bytes,
        },
        options.written,
      );
    } finally {
      initial.destroy();
    }
  }

  async duplicate(note: NoteRecord) {
    const session = await this.open(note);
    return this.create(noteWorkspace(note), {
      title: session.getSummary().title + " copy",
      template: Y.encodeStateAsUpdate(session.doc),
      organization: {
        containerId: note.containerId,
        tags: note.tags,
        inbox: note.inbox,
        archived: note.archived,
      },
    });
  }

  async today(workspace: WorkspaceId) {
    const date = localDay();
    return this.create(workspace, {
      dailyDate: date,
      template: "journal",
      title: "Daily note · " + date,
    });
  }

  async capture(workspace: WorkspaceId, capture: string) {
    const value = capture.trim();
    if (!value)
      return this.create(workspace, { organization: { inbox: true } });
    const draft = new Y.Doc();
    try {
      const metadata = draft.getMap("metadata");
      metadata.set(
        "title",
        value.split(/\r?\n/)[0]?.slice(0, 100) || "Inbox note",
      );
      metadata.set("formatVersion", documentFormat);
      const blocks = value.split(/\r?\n/).map((line) => {
        const block = new Y.XmlElement("paragraph");
        if (line) {
          const content = new Y.XmlText();
          const href = /^(?:https?:\/\/[^\s]+)$/i.test(line)
            ? noteLink(line)
            : null;
          content.insert(0, line, href ? { link: { href } } : undefined);
          block.insert(0, [content]);
        }
        return block;
      });
      draft.getXmlFragment(noteBody).insert(0, blocks);
      return await this.create(workspace, {
        template: Y.encodeStateAsUpdate(draft),
        organization: { inbox: true },
        written: true,
      });
    } finally {
      draft.destroy();
    }
  }

  open(ref: NoteRecord) {
    const existing = this.opened.get(ref.noteId);
    if (existing) return existing;
    const session = new NoteSession(ref, this.storage, this.onPending);
    const loading = session
      .load()
      .then(() => {
        this.sessions.add(session);
        return session;
      })
      .catch((error: unknown) => {
        this.opened.delete(ref.noteId);
        session.doc.destroy();
        throw error;
      });
    this.opened.set(ref.noteId, loading);
    return loading;
  }
}

let localNotes: LocalNotes | undefined;

export function getLocalNotes() {
  localNotes ??= new LocalNotes(new IndexedDbWorkspace());
  return localNotes;
}
