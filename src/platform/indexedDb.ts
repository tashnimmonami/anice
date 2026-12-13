import { checkLearning, type Learning } from "../domain/learning";
import {
  academicParent,
  checkAcademic,
  institutionId,
  sourceKinds,
  type Academic,
  type AcademicDraft,
} from "../domain/student";
import {
  checkHabit,
  checkPlanFields,
  habitEntryId,
  habitOccurrence,
  habitStates,
  linksProgress,
  measuredLinks,
  normalizePlan,
  planKinds,
  planProgress,
  planningActivityId,
  reviseSchedule,
  type Habit,
  type HabitEntry,
  type HabitFields,
  type HabitState,
  type Milestone,
  type MilestoneFields,
  type Plan,
  type PlanFields,
  type PlanKind,
  type PlanLink,
  type PlanRecord,
  type RevisionRef,
} from "../domain/planning";
import {
  activityDay,
  checkActivityAmount,
  focusActivity,
  manualActivityCategories,
  retainsTaskActivity,
  taskActivity,
  taskActivityId,
  taskActivityKey,
  type ActivityEvent,
  type ActivityRef,
  type FocusActivityCorrection,
  type ManualActivity,
} from "../domain/activity";
import { hasWrittenChange } from "../domain/noteActivity";
import {
  checkCountdown,
  countdownWidgetSnapshot,
  normalizeCountdown,
  type CountdownFields,
  type CountdownRecord,
  type CountdownRef,
  type CountdownWidgetPort,
  type CountdownWidgetSnapshot,
} from "../domain/countdowns";
import {
  anchorsFor,
  checkTaskFields,
  nextOccurrence,
  localZone,
  normalizeTask,
  plainDate,
  type LegacyTask,
  type TaskCompletion,
  type TaskFields,
  type TaskRecord,
} from "../domain/tasks";
import {
  portableArchiveLimit,
  portableEntryLimit,
  portableRowLimit,
  type PortableWorkspace,
} from "../domain/portableWorkspace";
import type {
  BackupPreferences,
  BackupPreferencesPort,
} from "./backupPreferences";
import type {
  BlobId,
  ContainerId,
  NoteOrganization,
  WorkspacePreferences,
  DocumentUpdate,
  LocalWorkspace,
  NewWorkspaceItem,
  NoteLifecycleMarker,
  NoteRecord,
  NoteRef,
  NoteVersion,
  RecoveryPolicy,
  WorkspaceId,
  WorkspaceItem,
  TaskId,
} from "../domain/workspace";
import { defaultRecoveryPolicy, noteBackupKey } from "../domain/workspace";
import {
  isNoteVisible,
  isWorkspaceVisible,
  searchableCollections,
  type Collection,
} from "../domain/workspaceAccess";
import type {
  BlobPort,
  NoteVersionCommand,
  StorageChange,
  StoragePort,
} from "./ports";

import {
  defaultTiming,
  namedZone,
  transitionTimer,
  type ClockSample,
  type TimerCommand,
  type TimerSession,
  type TimingState,
} from "../domain/timing";

const sessionKey = (id: string) => ["session", id];
const sessionRange = () => IDBKeyRange.bound(["session"], ["session", []]);

export const databaseName = "anice-workspace";
// Older clients must not bypass the lifecycle and permanent-deletion checks.
export const databaseVersion = 14;

type Store =
  | "workspaces"
  | "notes"
  | "updates"
  | "records"
  | "items"
  | "blobs"
  | "versions"
  | "lifecycle"
  | "timing"
  | "countdown-widgets"
  | "activity";
type StoredCountdownWidget = {
  grant: string;
  workspace: WorkspaceId;
  snapshot: CountdownWidgetSnapshot;
};
type StoredUpdate = DocumentUpdate & NoteRef;
type StoredVersion = NoteVersion & NoteRef;
const accessStores: Store[] = ["notes", "workspaces", "items"];
const recoveryStores: Store[] = [
  ...accessStores,
  "updates",
  "records",
  "blobs",
  "versions",
  "lifecycle",
];
const portableStores: Store[] = [...recoveryStores, "timing", "activity"];
const activityZoneKey = ["device", "activity-zone"];
const dayMs = 24 * 60 * 60 * 1000;
const restoreReceiptKey = ["device", "last-workspace-restore"];

function request<T>(operation: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error);
  });
}

function transactionComplete(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(
        transaction.error ??
          new DOMException("The transaction was aborted.", "AbortError"),
      );
  });
}

function migrate(
  db: IDBDatabase,
  transaction: IDBTransaction,
  oldVersion: number,
) {
  if (oldVersion < 1) {
    db.createObjectStore("workspaces");
    db.createObjectStore("notes", { keyPath: ["workspaceId", "noteId"] });
    db.createObjectStore("updates", {
      keyPath: ["workspaceId", "noteId", "updateId"],
    });
    db.createObjectStore("records");
    db.createObjectStore("items");
    db.createObjectStore("blobs");
  }
  if (oldVersion < 2) {
    transaction.objectStore("notes").createIndex("workspace", "workspaceId");
    transaction
      .objectStore("updates")
      .createIndex("note", ["workspaceId", "noteId"]);
  }
  if (oldVersion < 5) {
    transaction
      .objectStore("workspaces")
      .createIndex("id", "id", { unique: true });
    const notes = transaction.objectStore("notes");
    notes.createIndex("location", "locationWorkspaceId");
    notes.createIndex("daily", ["workspaceId", "dailyDate"], { unique: true });
    const cursor = notes.openCursor();
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      const note = row.value as NoteRecord;
      note.locationWorkspaceId ??= note.workspaceId;
      note.modifiedAt ??= note.createdAt;
      row.update(note);
      row.continue();
    };
  }
  if (oldVersion < 7) {
    const versions = db.createObjectStore("versions", {
      keyPath: ["workspaceId", "noteId", "id"],
    });
    versions.createIndex("note", ["workspaceId", "noteId"]);
    versions.createIndex("sequence", ["workspaceId", "noteId", "sequence"]);
    versions.createIndex("createdAt", "createdAt");
    const lifecycle = db.createObjectStore("lifecycle", {
      keyPath: ["workspaceId", "noteId"],
    });
    const cursor = transaction.objectStore("notes").openCursor();
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      const { workspaceId, noteId, trashedAt, locationWorkspaceId } =
        row.value as NoteRecord;
      if (trashedAt !== undefined) {
        lifecycle.add({
          workspaceId,
          noteId,
          locationWorkspaceId: locationWorkspaceId ?? workspaceId,
          operationId: crypto.randomUUID(),
          generation: 1,
          state: "trashed",
          changedAt: trashedAt,
        } satisfies NoteLifecycleMarker);
      }
      row.continue();
    };
  }
  if (oldVersion < 9) db.createObjectStore("timing");
  if (oldVersion < 10)
    db.createObjectStore("countdown-widgets").createIndex("grant", "grant", {
      unique: true,
    });
  if (oldVersion < 11) {
    const zone = localZone();
    transaction.objectStore("records").put(zone, activityZoneKey);
    const ledger = db.createObjectStore("activity", { keyPath: "id" });
    ledger.createIndex("day", "day");
    ledger.createIndex("source", ["source", "reference"]);
    if (oldVersion >= 9) {
      const cursor = transaction
        .objectStore("timing")
        .openCursor(sessionRange());
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        const event = focusActivity(row.value as TimerSession, zone);
        if (event) ledger.put(event);
        row.continue();
      };
    }
    if (oldVersion >= 8) {
      const items = transaction.objectStore("items");
      const cursor = items.openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        const [workspace, kind] = row.primaryKey as [
          WorkspaceId,
          string,
          string,
        ];
        if (kind === "task-completion") {
          const completion = row.value as TaskCompletion;
          const lookup = items.get([workspace, "task", completion.taskId]);
          lookup.onsuccess = () => {
            const task = lookup.result as TaskRecord | LegacyTask | undefined;
            if (task && retainsTaskActivity(normalizeTask(task), completion))
              ledger.put(taskActivity(workspace, completion, zone));
          };
        }
        row.continue();
      };
    }
  }
}

export class IndexedDbWorkspace
  implements StoragePort, BlobPort, BackupPreferencesPort, CountdownWidgetPort
{
  private connection?: Promise<IDBDatabase>;
  private readonly listeners = new Set<
    (change: StorageChange, remote: boolean) => void
  >();
  private channel?: BroadcastChannel;

  constructor(private readonly name = databaseName) {}

  private connect() {
    if (this.connection) return this.connection;
    const opening = new Promise<IDBDatabase>((resolve, reject) => {
      const operation = indexedDB.open(this.name, databaseVersion);
      let migrationError: unknown;
      let blocked = false;
      operation.onupgradeneeded = (event) => {
        if (!operation.transaction) return;
        if (blocked) {
          operation.transaction.abort();
          return;
        }
        try {
          migrate(operation.result, operation.transaction, event.oldVersion);
        } catch (error) {
          migrationError = error;
          operation.transaction.abort();
        }
      };
      operation.onblocked = () => {
        blocked = true;
        reject(
          new DOMException(
            "Close other workspace tabs and retry the upgrade.",
            "InvalidStateError",
          ),
        );
      };
      operation.onerror = () => reject(migrationError ?? operation.error);
      operation.onsuccess = () => {
        const db = operation.result;
        if (blocked) {
          db.close();
          return;
        }
        const invalidate = () => {
          db.close();
          if (this.connection === opening) this.connection = undefined;
        };
        db.onversionchange = invalidate;
        db.onclose = invalidate;
        resolve(db);
      };
    });
    this.connection = opening;
    void opening.catch(() => {
      if (this.connection === opening) this.connection = undefined;
    });
    return opening;
  }

  private async transact<T>(
    stores: Store[],
    mode: IDBTransactionMode,
    work: (transaction: IDBTransaction) => Promise<T>,
  ) {
    const db = await this.connect();
    const transaction = db.transaction(
      stores,
      mode,
      mode === "readwrite" ? { durability: "strict" } : undefined,
    );
    const completion = transactionComplete(transaction);
    try {
      const [value] = await Promise.all([work(transaction), completion]);
      return value;
    } catch (error) {
      try {
        transaction.abort();
      } catch {
        // The failing request may already have aborted the transaction.
      }
      const commitError = await completion.then(
        () => undefined,
        (reason: unknown) => reason,
      );
      if (
        error instanceof DOMException &&
        error.name === "AbortError" &&
        commitError instanceof DOMException &&
        commitError.name !== "AbortError"
      )
        throw commitError;
      throw error;
    }
  }

  subscribe(listener: (change: StorageChange, remote: boolean) => void) {
    this.listeners.add(listener);
    if (!this.channel && typeof BroadcastChannel !== "undefined") {
      try {
        this.channel = new BroadcastChannel(this.name);
        this.channel.onmessage = ({ data }: MessageEvent<unknown>) => {
          if (
            data === "notes" ||
            data === "updates" ||
            data === "organization" ||
            data === "history" ||
            data === "tasks" ||
            data === "timing" ||
            data === "activity"
          )
            this.notify(data, true);
        };
      } catch {
        // Subscribers can catch up directly from storage when channels are unavailable.
      }
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.channel?.close();
        this.channel = undefined;
      }
    };
  }

  private notify(change: StorageChange, remote: boolean) {
    this.listeners.forEach((listener) => listener(change, remote));
  }

  private committed(change: StorageChange) {
    try {
      this.channel?.postMessage(change);
    } catch {
      // Sending a best-effort hint does not affect the committed transaction.
    }
    this.notify(change, false);
  }

  private async timingState(store: IDBObjectStore) {
    return (await request(store.get("state"))) as TimingState | undefined;
  }

  private async timingHistory(store: IDBObjectStore) {
    const history = (await request(
      store.getAll(sessionRange()),
    )) as TimerSession[];
    return history.sort(
      (a, b) => b.endedAt - a.endedAt || a.id.localeCompare(b.id),
    );
  }

  readTiming() {
    return this.transact(["timing"], "readonly", async (transaction) => {
      const store = transaction.objectStore("timing");
      const [state, history] = await Promise.all([
        this.timingState(store),
        this.timingHistory(store),
      ]);
      return { ...(state ?? defaultTiming), history };
    });
  }

  private async activityZone(transaction: IDBTransaction) {
    return (
      ((await request(
        transaction.objectStore("records").get(activityZoneKey),
      )) as string) ?? localZone()
    );
  }

  readPlanningActivity(workspace: WorkspaceId) {
    return this.transact(["activity", "workspaces"], "readonly", async (tx) => {
      await this.recoveryWorkspace(tx, workspace);
      const ledger = tx.objectStore("activity");
      const events = await Promise.all(
        (["habit", "milestone"] as const).map((source) => {
          const prefix = planningActivityId(source, workspace, "");
          return request(
            ledger.getAll(IDBKeyRange.bound(prefix, prefix + "\uffff")),
          ) as Promise<ActivityEvent[]>;
        }),
      );
      return events.flat();
    });
  }

  readActivity(year: number) {
    if (!Number.isInteger(year) || year < 1970 || year > 9999)
      throw new Error("Choose a year from 1970 to 9999.");
    const first = year + "-01-01";
    const last = year + "-12-31";
    return this.transact(
      [...accessStores, "activity", "records", "timing"],
      "readonly",
      async (transaction) => {
        const [zone, entries, workspaces] = await Promise.all([
          this.activityZone(transaction),
          request(
            transaction
              .objectStore("activity")
              .index("day")
              .getAll(IDBKeyRange.bound(first, last)),
          ) as Promise<ActivityEvent[]>,
          request(transaction.objectStore("workspaces").getAll()) as Promise<
            LocalWorkspace[]
          >,
        ]);
        const visible = new Set(
          workspaces.filter(isWorkspaceVisible).map(({ id }) => id),
        );
        const notes = transaction.objectStore("notes");
        const items = transaction.objectStore("items");
        const visibility = new Map<string, Promise<boolean>>();
        const collections = new Map<
          WorkspaceId,
          ReturnType<IndexedDbWorkspace["visibleCollections"]>
        >();
        const allowed = (event: ActivityEvent) => {
          if (event.source === "manual") return Promise.resolve(true);
          if (!event.reference) return Promise.resolve(false);
          if (event.source === "focus")
            return request(
              transaction
                .objectStore("timing")
                .getKey(sessionKey(event.reference)),
            ).then((key) => key !== undefined);
          if (!event.workspaceId) return Promise.resolve(false);
          if (event.source === "review")
            return Promise.resolve(visible.has(event.workspaceId));
          const workspace = event.workspaceId;
          const reference = event.reference;
          const key = event.source + ":" + reference;
          const known = visibility.get(key);
          if (known) return known;
          const check = async () => {
            if (event.source === "task")
              return (
                visible.has(workspace) &&
                (await request(
                  items.getKey([
                    workspace,
                    "task",
                    reference.slice(workspace.length + 1),
                  ]),
                )) !== undefined
              );
            if (event.source === "habit" || event.source === "milestone")
              return (
                visible.has(workspace) &&
                (await request(
                  items.getKey([
                    workspace,
                    event.source === "habit" ? "habit-entry" : "milestone",
                    reference,
                  ]),
                )) !== undefined
              );
            const note = (await request(notes.get([workspace, reference]))) as
              NoteRecord | undefined;
            if (!note || note.trashedAt !== undefined) return false;
            const location = note.locationWorkspaceId ?? workspace;
            if (!visible.has(location)) return false;
            let permitted = collections.get(location);
            if (!permitted) {
              permitted = this.visibleCollections(transaction, location);
              collections.set(location, permitted);
            }
            return isNoteVisible(note, await permitted);
          };
          const pending = check();
          visibility.set(key, pending);
          return pending;
        };
        const events = await Promise.all(
          entries.map(async (event) =>
            (await allowed(event)) ? event : undefined,
          ),
        );
        return {
          zone,
          events: events.filter((event): event is ActivityEvent => !!event),
        };
      },
    );
  }

  async setActivityZone(value: string) {
    await this.putValue("records", activityZoneKey, namedZone(value));
    this.committed("activity");
  }

  async saveManualActivity(
    id: string,
    fields: ManualActivity,
    revision?: number,
  ) {
    const label = fields.label.trim();
    if (
      !/^manual:[a-z\d-]{1,80}$/i.test(id) ||
      !manualActivityCategories.includes(fields.category) ||
      label.length > 120
    )
      throw new Error(
        "Choose a manual activity and use a label up to 120 characters.",
      );
    checkActivityAmount(fields.category, fields.at, fields.quantity);
    const saved = await this.transact(
      ["activity", "records"],
      "readwrite",
      async (transaction) => {
        const store = transaction.objectStore("activity");
        const previous = (await request(store.get(id))) as
          ActivityEvent | undefined;
        if (
          previous &&
          revision === undefined &&
          previous.source === "manual" &&
          previous.at === fields.at &&
          previous.quantity === fields.quantity &&
          previous.category === fields.category &&
          previous.label === (label || undefined)
        )
          return previous;
        if (
          revision !== previous?.revision ||
          (previous && previous.source !== "manual")
        )
          throw new Error(
            "This activity changed in another view. Reopen it before editing.",
          );
        const zone = previous?.zone ?? (await this.activityZone(transaction));
        const event: ActivityEvent = {
          ...fields,
          id,
          source: "manual",
          label: label || undefined,
          zone,
          day: activityDay(fields.at, zone),
          revision: (previous?.revision ?? 0) + 1,
        };
        await request(store.put(event));
        return event;
      },
    );
    this.committed("activity");
    return saved;
  }

  async deleteManualActivity(ref: ActivityRef) {
    await this.transact(["activity"], "readwrite", async (transaction) => {
      const store = transaction.objectStore("activity");
      const event = (await request(store.get(ref.id))) as
        ActivityEvent | undefined;
      if (
        !event ||
        event.source !== "manual" ||
        event.revision !== ref.revision
      )
        throw new Error(
          "This activity changed in another view. Reopen it before deleting.",
        );
      await request(store.delete(ref.id));
    });
    this.committed("activity");
  }

  async correctFocusActivity(
    ref: ActivityRef,
    fields: FocusActivityCorrection,
  ) {
    checkActivityAmount("focus", fields.at, fields.quantity);
    await this.transact(["activity"], "readwrite", async (transaction) => {
      const store = transaction.objectStore("activity");
      const event = (await request(store.get(ref.id))) as
        ActivityEvent | undefined;
      if (!event || event.source !== "focus" || event.revision !== ref.revision)
        throw new Error(
          "This focus activity changed in another view. Reopen it before editing.",
        );
      await request(
        store.put({
          ...event,
          ...fields,
          day: activityDay(fields.at, event.zone),
          revision: event.revision + 1,
        } satisfies ActivityEvent),
      );
    });
    this.committed("activity");
  }

  private async removeActivity(
    transaction: IDBTransaction,
    source: "note" | "task",
    reference: string,
  ) {
    const store = transaction.objectStore("activity");
    const keys = await request(
      store.index("source").getAllKeys([source, reference]),
    );
    await Promise.all(keys.map((key) => request(store.delete(key))));
  }

  private async recordWrittenActivity(
    transaction: IDBTransaction,
    note: NoteRecord,
    at: number,
    change: Uint8Array,
    history?: () => Promise<StoredUpdate[]>,
  ) {
    const zone = await this.activityZone(transaction);
    const day = activityDay(at, zone);
    const id = "note:" + note.noteId + ":" + day;
    const ledger = transaction.objectStore("activity");
    if ((await request(ledger.getKey(id))) !== undefined) return;
    const journal = history ? await history() : [];
    if (
      hasWrittenChange(
        journal.map(({ bytes }) => bytes),
        change,
      )
    )
      await request(
        ledger.add({
          id,
          source: "note",
          category: "notes",
          reference: note.noteId,
          workspaceId: note.workspaceId,
          at,
          zone,
          day,
          quantity: 1,
          revision: 1,
        } satisfies ActivityEvent),
      );
  }

  async applyTiming(command: TimerCommand, sample: ClockSample) {
    const { changed, refused } = await this.transact(
      ["timing", "records", "activity"],
      "readwrite",
      async (transaction) => {
        const store = transaction.objectStore("timing");
        const previous = (await this.timingState(store)) ?? defaultTiming;
        const result = transitionTimer(previous, command, sample, () =>
          crypto.randomUUID(),
        );
        const changed = result.state !== previous;
        if (changed) await request(store.put(result.state, "state"));
        if (result.finished) {
          await request(
            store.add(result.finished, sessionKey(result.finished.id)),
          );
          if (
            result.finished.kind === "focus" &&
            result.finished.outcome === "completed"
          ) {
            const event = focusActivity(
              result.finished,
              await this.activityZone(transaction),
            );
            if (event)
              await request(transaction.objectStore("activity").add(event));
          }
        }
        return { changed, refused: result.refused };
      },
    );
    if (changed) this.committed("timing");
    if (refused) throw new Error(refused);
  }

  readPortableWorkspace() {
    return this.transact(portableStores, "readonly", async (transaction) => {
      const read = <T>(store: Store) =>
        request(transaction.objectStore(store).getAll()) as Promise<T[]>;
      let binaryBytes = 0;
      function include(bytes: Uint8Array | undefined) {
        if (!bytes) return;
        binaryBytes += bytes.byteLength;
        if (
          bytes.byteLength > portableEntryLimit ||
          binaryBytes > portableArchiveLimit * 0.75
        )
          throw new Error(
            "Saved files and documents exceed the backup size limits.",
          );
      }
      function scan<Value, Result>(
        name: Store,
        project: (value: Value, key: IDBValidKey) => Result,
      ) {
        return new Promise<Result[]>((resolve, reject) => {
          const cursor = transaction.objectStore(name).openCursor();
          const rows: Result[] = [];
          cursor.onerror = () => reject(cursor.error);
          cursor.onsuccess = () => {
            const row = cursor.result;
            if (!row) {
              resolve(rows);
              return;
            }
            try {
              rows.push(project(row.value as Value, row.primaryKey));
              row.continue();
            } catch (error) {
              reject(error);
            }
          };
        });
      }
      const stores = portableStores.filter((store) => store !== "records");
      const counts = await Promise.all(
        stores.map((name) => request(transaction.objectStore(name).count())),
      );
      if (counts.reduce((total, count) => total + count, 0) > portableRowLimit)
        throw new Error("The workspace has too many records for one backup.");
      const [personal, workspaces, notes, items] = await Promise.all([
        request(
          transaction.objectStore("workspaces").get("personal"),
        ) as Promise<LocalWorkspace | undefined>,
        read<LocalWorkspace>("workspaces"),
        read<NoteRecord>("notes"),
        scan("items", (item: WorkspaceItem, key) => {
          if (item.kind === "template") include(item.document);
          return {
            item,
            workspaceId: (key as [WorkspaceId, string, string])[0],
          };
        }),
      ]);
      if (
        !personal ||
        workspaces.some((workspace) => !isWorkspaceVisible(workspace))
      )
        throw new Error(
          "Unlock all local workspaces before making a complete backup.",
        );
      const collections = new Map<WorkspaceId, Collection[]>();
      for (const { workspaceId, item } of items) {
        if (item.kind !== "folder" && item.kind !== "notebook") continue;
        const list = collections.get(workspaceId) ?? [];
        list.push(item);
        collections.set(workspaceId, list);
      }
      const allowed = new Map(
        [...collections].map(([id, values]) => {
          const visible = searchableCollections(values);
          if (visible.size !== values.length)
            throw new Error("Unlock all local collections before backing up.");
          return [id, visible] as const;
        }),
      );
      const empty = new Set<ContainerId>();
      if (
        notes.some(
          (note) =>
            !isNoteVisible(
              note,
              allowed.get(note.locationWorkspaceId ?? note.workspaceId) ??
                empty,
            ),
        )
      )
        throw new Error(
          "Unlock all local notes before making a complete backup.",
        );
      const [updates, blobs, versions, lifecycle] = await Promise.all([
        scan(
          "updates",
          ({ workspaceId, noteId, updateId, bytes }: StoredUpdate) => {
            include(bytes);
            return { ref: { workspaceId, noteId }, updateId, bytes };
          },
        ),
        scan("blobs", (blob: { bytes: Uint8Array; mediaType: string }, key) => {
          include(blob.bytes);
          const [workspaceId, id] = key as [WorkspaceId, BlobId];
          return { ...blob, workspaceId, id };
        }),
        scan("versions", (version: StoredVersion) => {
          include(version.document);
          return version;
        }),
        read<NoteLifecycleMarker>("lifecycle"),
      ]);
      const timingStore = transaction.objectStore("timing");
      const timingState = await this.timingState(timingStore);
      let timing: PortableWorkspace["timing"];
      if (timingState) {
        const { settings, nextPhase, focuses } = timingState;
        timing = {
          settings,
          nextPhase,
          focuses,
          history: await this.timingHistory(timingStore),
        };
      }
      return {
        timing,
        activity: {
          zone: await this.activityZone(transaction),
          events: await read<ActivityEvent>("activity"),
        },
        workspaces: workspaces.map((workspace) => ({
          workspace,
          personal: workspace.id === personal.id,
        })),
        notes: notes.map((note) => ({
          ...note,
          modifiedAt: note.modifiedAt ?? note.createdAt,
          locationWorkspaceId: note.locationWorkspaceId ?? note.workspaceId,
        })),
        updates,
        items,
        blobs,
        versions,
        lifecycle,
      };
    });
  }

  async restorePortableWorkspace(snapshot: PortableWorkspace) {
    const restored = await this.transact(
      portableStores,
      "readwrite",
      async (transaction) => {
        const workspaceStore = transaction.objectStore("workspaces");
        const occupied = portableStores.filter(
          (name) => name !== "workspaces" && name !== "records",
        );
        const [workspaceKeys, counts] = await Promise.all([
          request(workspaceStore.getAllKeys()),
          Promise.all(
            occupied.map((name) =>
              request(transaction.objectStore(name).count()),
            ),
          ),
        ]);
        const existing = (await request(workspaceStore.get("personal"))) as
          LocalWorkspace | undefined;
        if (
          counts.some(Boolean) ||
          workspaceKeys.some((key) => key !== "personal") ||
          (existing && Object.keys(existing).some((key) => key !== "id"))
        )
          throw new Error(
            "This installation already has workspace data. Restore into a clean browser profile to avoid duplicates.",
          );
        const personal = snapshot.workspaces.find((item) => item.personal);
        if (!personal) throw new Error("The backup has no personal workspace.");
        const add = async <T>(store: Store, value: T, key?: IDBValidKey) =>
          request(transaction.objectStore(store).add(value, key));
        // Only the pristine app-generated placeholder may be removed.
        await request(workspaceStore.delete("personal"));
        await Promise.all([
          ...snapshot.workspaces.map(({ personal, workspace }) =>
            add("workspaces", workspace, personal ? "personal" : workspace.id),
          ),
          ...snapshot.notes.map((note) => add("notes", note)),
          ...snapshot.updates.map((update) =>
            add("updates", { ...update, ...update.ref }),
          ),
          ...snapshot.items.map(({ workspaceId, item }) =>
            add("items", item, [workspaceId, item.kind, item.id]),
          ),
          ...snapshot.blobs.map(({ workspaceId, id, bytes, mediaType }) =>
            add("blobs", { bytes, mediaType }, [workspaceId, id]),
          ),
          ...snapshot.versions.map((version) => add("versions", version)),
          ...snapshot.lifecycle.map((marker) => add("lifecycle", marker)),
          request(
            transaction
              .objectStore("records")
              .put(Date.now(), restoreReceiptKey),
          ),
        ]);
        if (snapshot.timing) {
          const { history, ...state } = snapshot.timing;
          await Promise.all([
            add("timing", state, "state"),
            ...history.map((session) =>
              add("timing", session, sessionKey(session.id)),
            ),
          ]);
        }
        const restoredActivity = snapshot.activity;
        if (restoredActivity) {
          await request(
            transaction
              .objectStore("records")
              .put(restoredActivity.zone, activityZoneKey),
          );
          await Promise.all(
            restoredActivity.events.map((event) => add("activity", event)),
          );
        } else {
          const zone = await this.activityZone(transaction);
          const tasks = new Map(
            snapshot.items.flatMap(({ workspaceId, item }) =>
              item.kind === "task"
                ? [
                    [
                      taskActivityKey(workspaceId, item.id),
                      normalizeTask(item),
                    ] as const,
                  ]
                : [],
            ),
          );
          const events = (snapshot.timing?.history ?? []).flatMap((session) => {
            const event = focusActivity(session, zone);
            return event ? [event] : [];
          });
          for (const { workspaceId, item } of snapshot.items) {
            if (item.kind !== "task-completion") continue;
            const task = tasks.get(taskActivityKey(workspaceId, item.taskId));
            if (task && retainsTaskActivity(task, item))
              events.push(taskActivity(workspaceId, item, zone));
          }
          await Promise.all(
            events.map((event) =>
              request(transaction.objectStore("activity").put(event)),
            ),
          );
        }
        return personal.workspace.id;
      },
    );
    this.committed("organization");
    return restored;
  }

  readBackupPreferences() {
    return this.get<BackupPreferences>("records", [
      "device",
      "portable-backup",
    ]);
  }

  writeBackupPreferences(preferences: Partial<BackupPreferences>) {
    return this.transact(["records"], "readwrite", async (transaction) => {
      const store = transaction.objectStore("records");
      const key = ["device", "portable-backup"];
      const current = (await request(store.get(key))) as
        BackupPreferences | undefined;
      const next = { intervalDays: null, ...current, ...preferences };
      await request(store.put(next, key));
      return next;
    });
  }

  openPersonalWorkspace() {
    return this.transact(["workspaces"], "readwrite", async (transaction) => {
      const store = transaction.objectStore("workspaces");
      const previous = (await request(store.get("personal"))) as
        LocalWorkspace | undefined;
      if (previous) return previous;
      const workspace: LocalWorkspace = {
        id: crypto.randomUUID() as WorkspaceId,
      };
      await request(store.add(workspace, "personal"));
      return workspace;
    });
  }

  listWorkspaces() {
    return this.transact(["workspaces"], "readonly", async (transaction) => {
      const workspaces: LocalWorkspace[] = await request(
        transaction.objectStore("workspaces").getAll(),
      );
      return workspaces;
    });
  }

  async createWorkspace(name: string) {
    const workspace: LocalWorkspace = {
      id: crypto.randomUUID() as WorkspaceId,
      name: name.trim(),
    };
    if (!workspace.name) throw new Error("Enter a workspace name.");
    await this.transact(["workspaces"], "readwrite", (transaction) =>
      request(
        transaction.objectStore("workspaces").add(workspace, workspace.id),
      ),
    );
    this.committed("organization");
    return workspace;
  }

  async updateWorkspace(
    workspace: WorkspaceId,
    changes: { name?: string; preferences?: Partial<WorkspacePreferences> },
  ) {
    await this.transact(["workspaces"], "readwrite", async (transaction) => {
      const store = transaction.objectStore("workspaces");
      const index = store.index("id");
      const [key, record] = await Promise.all([
        request(index.getKey(workspace)),
        request(index.get(workspace)),
      ]);
      if (key === undefined || !record)
        throw new Error("This workspace is unavailable.");
      if (changes.name !== undefined && !changes.name.trim())
        throw new Error("Enter a workspace name.");
      const prior = record as LocalWorkspace;
      await request(
        store.put(
          {
            ...prior,
            ...changes,
            preferences: changes.preferences
              ? { ...prior.preferences, ...changes.preferences }
              : prior.preferences,
          },
          key,
        ),
      );
    });
    this.committed("organization");
  }

  listNotes(workspace: WorkspaceId) {
    return this.transact(["notes"], "readonly", async (transaction) => {
      const notes: NoteRecord[] = await request(
        transaction.objectStore("notes").index("location").getAll(workspace),
      );
      return notes.sort(
        (a, b) => b.createdAt - a.createdAt || a.noteId.localeCompare(b.noteId),
      );
    });
  }

  listAllNotes() {
    return this.transact(["notes"], "readonly", async (transaction) => {
      const notes: NoteRecord[] = await request(
        transaction.objectStore("notes").getAll(),
      );
      return notes;
    });
  }

  readWorkspaceNoteProjection<T>(
    workspace: WorkspaceId,
    project: (note: NoteRecord, updates: readonly DocumentUpdate[]) => T,
    signal: AbortSignal,
  ) {
    return this.transact(
      [...accessStores, "updates"],
      "readonly",
      async (transaction) => {
        signal.throwIfAborted();
        await this.recoveryWorkspace(transaction, workspace);
        const [items, notes] = await Promise.all([
          request(
            transaction
              .objectStore("items")
              .getAll(IDBKeyRange.bound([workspace], [workspace, []])),
          ) as Promise<WorkspaceItem[]>,
          request(
            transaction
              .objectStore("notes")
              .index("location")
              .getAll(workspace),
          ) as Promise<NoteRecord[]>,
        ]);
        const allowed = searchableCollections(
          items.filter(
            (item): item is Collection =>
              item.kind === "folder" || item.kind === "notebook",
          ),
        );
        const readable = notes.filter(
          (note) =>
            note.trashedAt === undefined && isNoteVisible(note, allowed),
        );
        const journal = transaction.objectStore("updates").index("note");
        const projected: T[] = [];
        for (let i = 0; i < readable.length; i += 12) {
          signal.throwIfAborted();
          const batch = await Promise.all(
            readable.slice(i, i + 12).map(async (note) => {
              const updates = (await request(
                journal.getAll([note.workspaceId, note.noteId]),
              )) as StoredUpdate[];
              return project(note, updates);
            }),
          );
          projected.push(...batch);
        }
        signal.throwIfAborted();
        return { notes: projected, items };
      },
    );
  }

  private async checkDestination(
    transaction: IDBTransaction,
    workspace: WorkspaceId,
    container?: ContainerId,
  ) {
    const workspaceKey = await request(
      transaction.objectStore("workspaces").index("id").getKey(workspace),
    );
    if (workspaceKey === undefined)
      throw new Error("This workspace is unavailable.");
    if (!container) return;
    const store = transaction.objectStore("items");
    const [folder, notebook] = await Promise.all([
      request(store.getKey([workspace, "folder", container])),
      request(store.getKey([workspace, "notebook", container])),
    ]);
    if (folder === undefined && notebook === undefined)
      throw new Error("This notebook or folder is unavailable.");
  }

  async createNote(
    note: NoteRecord,
    initialUpdate: DocumentUpdate,
    written = false,
  ) {
    if (
      initialUpdate.ref.noteId !== note.noteId ||
      initialUpdate.ref.workspaceId !== note.workspaceId
    ) {
      throw new Error("The initial update belongs to a different note.");
    }
    const created = await this.transact(
      [
        "notes",
        "updates",
        "workspaces",
        "items",
        "lifecycle",
        "activity",
        "records",
      ],
      "readwrite",
      async (transaction) => {
        const notes = transaction.objectStore("notes");
        if (
          await request(
            transaction
              .objectStore("lifecycle")
              .getKey([note.workspaceId, note.noteId]),
          )
        )
          throw new Error("This note ID already has a lifecycle record.");
        if (note.dailyDate) {
          const existing = (await request(
            notes.index("daily").get([note.workspaceId, note.dailyDate]),
          )) as NoteRecord | undefined;
          if (existing) return existing;
        }
        const locationWorkspaceId =
          note.locationWorkspaceId ?? note.workspaceId;
        await this.checkDestination(
          transaction,
          locationWorkspaceId,
          note.containerId,
        );
        const record = {
          ...note,
          locationWorkspaceId,
          modifiedAt: note.createdAt,
        };
        const update: StoredUpdate = { ...initialUpdate, ...initialUpdate.ref };
        await Promise.all([
          request(notes.add(record)),
          request(transaction.objectStore("updates").add(update)),
        ]);
        if (written)
          await this.recordWrittenActivity(
            transaction,
            record,
            note.createdAt,
            initialUpdate.bytes,
          );
        return record;
      },
    );
    this.committed("notes");
    return created;
  }

  async updateNoteOrganization(
    ref: NoteRef,
    changes: Pick<
      NoteOrganization,
      "tags" | "pinned" | "favorite" | "archived" | "inbox" | "revisitAt"
    >,
  ) {
    await this.transact(["notes"], "readwrite", async (transaction) => {
      const store = transaction.objectStore("notes");
      const note = (await request(store.get([ref.workspaceId, ref.noteId]))) as
        NoteRecord | undefined;
      if (!note || note.trashedAt !== undefined)
        throw new Error("This note is unavailable.");
      await request(store.put({ ...note, ...changes }));
    });
    this.committed("notes");
  }

  async moveNotes(
    refs: readonly NoteRef[],
    workspace: WorkspaceId,
    container?: ContainerId,
  ) {
    await this.transact(
      ["notes", "workspaces", "items"],
      "readwrite",
      async (transaction) => {
        await this.checkDestination(transaction, workspace, container);
        const store = transaction.objectStore("notes");
        const notes = await Promise.all(
          refs.map(
            ({ workspaceId, noteId }) =>
              request(store.get([workspaceId, noteId])) as Promise<
                NoteRecord | undefined
              >,
          ),
        );
        if (notes.some((note) => !note || note.trashedAt !== undefined)) {
          throw new Error("A selected note is unavailable. Nothing was moved.");
        }
        await Promise.all(
          notes.map((note) =>
            request(
              store.put({
                ...note,
                locationWorkspaceId: workspace,
                containerId: container,
                inbox: false,
              }),
            ),
          ),
        );
      },
    );
    this.committed("notes");
  }

  private async workspaceTasks(
    transaction: IDBTransaction,
    workspace: WorkspaceId,
  ) {
    const store = transaction.objectStore("items");
    const range = IDBKeyRange.bound(
      [workspace, "task"],
      [workspace, "task", []],
    );
    const rows = (await request(store.getAll(range))) as (
      TaskRecord | LegacyTask
    )[];
    return rows.map(normalizeTask);
  }

  private async currentCountdown(
    transaction: IDBTransaction,
    workspace: WorkspaceId,
    existing: CountdownRef,
  ) {
    const record = (await request(
      transaction
        .objectStore("items")
        .get([workspace, "countdown", existing.id]),
    )) as CountdownRecord | undefined;
    const prior = record && normalizeCountdown(record);
    if (!prior || prior.revision !== existing.revision)
      throw new Error(
        "This countdown changed or was deleted. Reopen it before making changes.",
      );
    return prior;
  }

  async saveCountdown(
    workspace: WorkspaceId,
    fields: CountdownFields,
    existing?: CountdownRef,
  ) {
    checkCountdown(fields);
    const saved = await this.transact(
      [...accessStores, "countdown-widgets"],
      "readwrite",
      async (transaction) => {
        await this.recoveryWorkspace(transaction, workspace);
        const prior =
          existing &&
          (await this.currentCountdown(transaction, workspace, existing));
        const items = transaction.objectStore("items");
        const links = [fields.linkedItem, fields.exam?.revisionPlan].filter(
          (link, index) => {
            const previous =
              index === 0 ? prior?.linkedItem : prior?.exam?.revisionPlan;
            return (
              link && (link.kind !== previous?.kind || link.id !== previous.id)
            );
          },
        );
        const notes = links.some((link) => link?.kind === "note")
          ? ((await request(
              transaction
                .objectStore("notes")
                .index("location")
                .getAll(workspace),
            )) as NoteRecord[])
          : [];
        const allowed = notes.length
          ? await this.visibleCollections(transaction, workspace)
          : new Set<ContainerId>();
        for (const link of links) {
          if (!link) continue;
          const available =
            link.kind === "note"
              ? notes.some(
                  (note) =>
                    note.noteId === link.id &&
                    note.trashedAt === undefined &&
                    isNoteVisible(note, allowed),
                )
              : (await request(items.getKey([workspace, "task", link.id]))) !==
                undefined;
          if (!available)
            throw new Error(
              "A linked note or task is no longer available in this workspace.",
            );
        }
        const countdown = {
          ...fields,
          kind: "countdown" as const,
          id: prior?.id ?? crypto.randomUUID(),
          name: fields.name.trim(),
          revision: (prior?.revision ?? 0) + 1,
        };
        await request(
          items[prior ? "put" : "add"](countdown, [
            workspace,
            "countdown",
            countdown.id,
          ]),
        );
        const widgets = transaction.objectStore("countdown-widgets");
        const key = [workspace, countdown.id];
        const widget = (await request(widgets.get(key))) as
          StoredCountdownWidget | undefined;
        if (widget) {
          if (countdown.archived) await request(widgets.delete(key));
          else
            await request(
              widgets.put(
                { ...widget, snapshot: countdownWidgetSnapshot(countdown) },
                key,
              ),
            );
        }
        return countdown;
      },
    );
    this.committed("tasks");
    return saved;
  }

  async deleteCountdown(workspace: WorkspaceId, existing: CountdownRef) {
    await this.transact(
      ["workspaces", "items", "countdown-widgets"],
      "readwrite",
      async (transaction) => {
        await this.recoveryWorkspace(transaction, workspace);
        await this.currentCountdown(transaction, workspace, existing);
        await request(
          transaction
            .objectStore("items")
            .delete([workspace, "countdown", existing.id]),
        );
        await request(
          transaction
            .objectStore("countdown-widgets")
            .delete([workspace, existing.id]),
        );
      },
    );
    this.committed("tasks");
  }

  async configureCountdownWidget(
    workspace: WorkspaceId,
    existing: CountdownRef,
    enabled: boolean,
  ) {
    await this.transact(
      ["workspaces", "items", "countdown-widgets"],
      "readwrite",
      async (transaction) => {
        await this.recoveryWorkspace(transaction, workspace);
        const countdown = await this.currentCountdown(
          transaction,
          workspace,
          existing,
        );
        const store = transaction.objectStore("countdown-widgets");
        const key = [workspace, existing.id];
        if (!enabled) {
          await request(store.delete(key));
          return;
        }
        if (countdown.archived)
          throw new Error(
            "Restore this countdown before authorizing a widget.",
          );
        const prior = (await request(store.get(key))) as
          StoredCountdownWidget | undefined;
        await request(
          store.put(
            {
              workspace,
              grant: prior?.grant ?? crypto.randomUUID(),
              snapshot: countdownWidgetSnapshot(countdown),
            } satisfies StoredCountdownWidget,
            key,
          ),
        );
      },
    );
    this.committed("tasks");
  }

  countdownWidgetGrant(workspace: WorkspaceId, id: string) {
    return this.transact(
      ["workspaces", "countdown-widgets"],
      "readonly",
      async (transaction) => {
        await this.recoveryWorkspace(transaction, workspace);
        const widget = (await request(
          transaction.objectStore("countdown-widgets").get([workspace, id]),
        )) as StoredCountdownWidget | undefined;
        return widget?.grant;
      },
    );
  }

  readCountdownWidget(grant: string) {
    return this.transact(
      ["workspaces", "countdown-widgets"],
      "readonly",
      async (transaction) => {
        const widget = (await request(
          transaction
            .objectStore("countdown-widgets")
            .index("grant")
            .get(grant),
        )) as StoredCountdownWidget | undefined;
        if (!widget) return undefined;
        const workspace = (await request(
          transaction
            .objectStore("workspaces")
            .index("id")
            .get(widget.workspace),
        )) as LocalWorkspace | undefined;
        return isWorkspaceVisible(workspace) ? widget.snapshot : undefined;
      },
    );
  }

  private async planningRecord<T extends Habit | Milestone | Plan>(
    store: IDBObjectStore,
    workspace: WorkspaceId,
    kind: T["kind"],
    existing: RevisionRef,
  ): Promise<T> {
    const stored = (await request(
      store.get([workspace, kind, existing.id]),
    )) as T | { kind: "project"; id: string; name: string } | undefined;
    const current = stored?.kind === "project" ? normalizePlan(stored) : stored;
    if (!current || current.revision !== existing.revision)
      throw new Error(
        "This item changed in another view. Reopen it before saving.",
      );
    return current as T;
  }

  async saveLearning(workspace: WorkspaceId, state: Learning) {
    checkLearning(state);
    await this.transact(
      ["workspaces", "items", "records", "activity"],
      "readwrite",
      async (tx) => {
        await this.recoveryWorkspace(tx, workspace);
        const store = tx.objectStore("items"),
          key = [workspace, state.kind, state.id];
        const previous = (await request(store.get(key))) as
          Learning | undefined;
        if ((previous?.revision ?? 0) !== state.revision)
          throw new Error(
            "Learning data changed in another view. Reopen the action and try again.",
          );
        const zone = await this.activityZone(tx),
          ledger = tx.objectStore("activity");
        const old = new Set(previous?.reviews.map((r) => r.id)),
          current = new Set(state.reviews.map((r) => r.id));
        for (const r of state.reviews)
          if (!old.has(r.id))
            await request(
              ledger.add({
                id: "review:" + workspace + ":" + r.id,
                workspaceId: workspace,
                source: "review",
                reference: r.id,
                category: "flashcards",
                at: r.at,
                day: activityDay(r.at, zone),
                zone,
                quantity: 1,
                revision: 1,
              } satisfies ActivityEvent),
            );
        for (const id of old)
          if (!current.has(id))
            await request(ledger.delete("review:" + workspace + ":" + id));
        await request(
          store.put({ ...state, revision: state.revision + 1 }, key),
        );
      },
    );
    this.committed("activity");
  }

  async saveAcademic(
    workspace: WorkspaceId,
    fields: AcademicDraft,
    existing?: { id: string; revision: number },
  ) {
    checkAcademic(fields);
    const saved = await this.transact(
      [...accessStores, "timing"],
      "readwrite",
      async (tx) => {
        await this.recoveryWorkspace(tx, workspace);
        const store = tx.objectStore("items");
        const read = (id: string) =>
          request(store.get([workspace, "academic", id])) as Promise<
            Academic | undefined
          >;
        const id =
          existing?.id ??
          (fields.type === "policy" ? institutionId : crypto.randomUUID());
        const prior = await read(id);
        if (
          prior?.revision !== existing?.revision ||
          (prior && prior.type !== fields.type)
        )
          throw new Error(
            "This academic record changed in another view. Reopen it before saving.",
          );
        if ("parentId" in fields) {
          const parent = await read(fields.parentId);
          if (
            parent?.type !== academicParent[fields.type] ||
            (prior && "parentId" in prior && prior.parentId !== fields.parentId)
          )
            throw new Error("The parent academic record is unavailable.");
        }
        if (fields.type === "revision") {
          const topics = await Promise.all(fields.topicIds.map(read));
          if (
            topics.some(
              (topic) =>
                topic?.type !== "topic" || topic.parentId !== fields.parentId,
            )
          )
            throw new Error(
              "Choose syllabus topics belonging to this subject.",
            );
        }
        if (fields.type === "subject") {
          const additions = fields.links.filter(
            (link) =>
              prior?.type !== "subject" ||
              !prior.links.some(
                (old) => old.type === link.type && old.id === link.id,
              ),
          );
          const notes = additions.some(({ type }) => type === "lecture")
            ? ((await request(
                tx.objectStore("notes").index("location").getAll(workspace),
              )) as NoteRecord[])
            : [];
          const visible = additions.some(
            ({ type }) => type === "lecture" || type === "notebook",
          )
            ? await this.visibleCollections(tx, workspace)
            : new Set<ContainerId>();
          for (const link of additions) {
            const kind = sourceKinds[link.type];
            if (kind === "note") {
              if (
                notes.some(
                  (note) =>
                    note.noteId === link.id &&
                    note.trashedAt === undefined &&
                    isNoteVisible(note, visible),
                )
              )
                continue;
            } else if (kind === "focus") {
              const session = (await request(
                tx.objectStore("timing").get(sessionKey(link.id)),
              )) as TimerSession | undefined;
              if (session?.kind === "focus" && session.outcome === "completed")
                continue;
            } else if (kind === "notebook") {
              if (
                visible.has(link.id as ContainerId) &&
                (await request(store.getKey([workspace, "notebook", link.id])))
              )
                continue;
            } else if (await request(store.getKey([workspace, kind, link.id])))
              continue;
            throw new Error("A study link is no longer available.");
          }
        }
        const row: Academic = {
          ...fields,
          name: fields.name.trim(),
          kind: "academic",
          id,
          revision: (prior?.revision ?? 0) + 1,
        };
        await request(store.put(row, [workspace, row.kind, id]));
        return row;
      },
    );
    this.committed("organization");
    return saved;
  }

  async saveHabit(
    workspace: WorkspaceId,
    fields: HabitFields,
    existing?: RevisionRef,
  ) {
    checkHabit(fields);
    const saved = await this.transact(
      ["workspaces", "items"],
      "readwrite",
      async (tx) => {
        await this.recoveryWorkspace(tx, workspace);
        const store = tx.objectStore("items");
        const prior =
          existing &&
          (await this.planningRecord<Habit>(
            store,
            workspace,
            "habit",
            existing,
          ));
        const zone = prior?.zone ?? namedZone(fields.zone);
        let day = activityDay(Date.now(), zone);
        if (prior) {
          const prefix = [workspace, "habit-entry", prior.id + "-"];
          const cursor = await request(
            store.openCursor(
              IDBKeyRange.bound(prefix, [
                workspace,
                "habit-entry",
                prior.id + "-\uffff",
              ]),
              "prev",
            ),
          );
          const lastEntry = cursor?.value as HabitEntry | undefined;
          if (lastEntry && lastEntry.day > day) day = lastEntry.day;
        }
        const { schedule, ...details } = fields;
        const habit: Habit = {
          ...details,
          zone,
          name: fields.name.trim(),
          kind: "habit",
          id: prior?.id ?? crypto.randomUUID(),
          revision: (prior?.revision ?? 0) + 1,
          schedules: reviseSchedule(
            prior,
            { ...schedule, weekdays: [...schedule.weekdays].sort() },
            day,
          ),
        };
        await request(store.put(habit, [workspace, habit.kind, habit.id]));
        return habit;
      },
    );
    this.committed("organization");
    return saved;
  }

  async setHabitEntry(
    workspace: WorkspaceId,
    habitRef: RevisionRef,
    date: string,
    state: HabitState | undefined,
    expectedRevision: number,
  ) {
    if (state !== undefined && !habitStates.includes(state))
      throw new Error("Choose a habit completion or skip state.");
    plainDate(date);
    await this.transact(
      ["workspaces", "items", "activity"],
      "readwrite",
      async (tx) => {
        await this.recoveryWorkspace(tx, workspace);
        const items = tx.objectStore("items");
        const habit = await this.planningRecord<Habit>(
          items,
          workspace,
          "habit",
          habitRef,
        );
        const at = Date.now();
        const today = activityDay(at, habit.zone);
        const occurrence = date <= today && habitOccurrence(habit, date);
        if (!occurrence)
          throw new Error("Choose a scheduled occurrence on or before today.");
        const id = habitEntryId(habit.id, occurrence.period);
        const key = [workspace, "habit-entry", id];
        const prior = (await request(items.get(key))) as HabitEntry | undefined;
        if (prior?.state === state) return;
        if ((prior?.revision ?? 0) !== expectedRevision)
          throw new Error(
            "This occurrence changed in another view. Review its current state.",
          );
        const ledger = tx.objectStore("activity");
        const eventId = planningActivityId("habit", workspace, id);
        if (!state) await request(items.delete(key));
        else {
          const entry: HabitEntry = {
            kind: "habit-entry",
            id,
            period: occurrence.period,
            habitId: habit.id,
            day: date,
            state,
            at,
            revision: at > (prior?.revision ?? 0) ? at : prior!.revision + 1,
          };
          await request(items.put(entry, key));
        }
        if (state === "completed")
          await request(
            ledger.put({
              id: eventId,
              source: "habit",
              category: "habits",
              reference: id,
              workspaceId: workspace,
              at,
              zone: habit.zone,
              day: date,
              quantity: 1,
              revision: 1,
            } satisfies ActivityEvent),
          );
        else await request(ledger.delete(eventId));
      },
    );
    this.committed("organization");
    this.committed("activity");
  }

  private async checkPlanningLinks(
    tx: IDBTransaction,
    workspace: WorkspaceId,
    links: readonly PlanLink[],
    prior?: readonly PlanLink[],
  ) {
    const check = links.filter(
      (link) =>
        !prior?.some((old) => old.kind === link.kind && old.id === link.id),
    );
    if (!check.length) return;
    const notes = (await request(
      tx.objectStore("notes").index("location").getAll(workspace),
    )) as NoteRecord[];
    const allowed = await this.visibleCollections(tx, workspace);
    const visible = new Set(
      notes
        .filter(
          (note) =>
            note.trashedAt === undefined && isNoteVisible(note, allowed),
        )
        .map((note) => String(note.noteId)),
    );
    const store = tx.objectStore("items");
    for (const link of check) {
      if (link.kind === "note") {
        if (visible.has(link.id)) continue;
      } else if (link.kind === "resource") {
        const attachment = (await request(
          store.get([workspace, "attachment", link.id]),
        )) as Extract<WorkspaceItem, { kind: "attachment" }> | undefined;
        if (attachment && visible.has(attachment.noteId)) continue;
      } else if (
        (await request(store.getKey([workspace, link.kind, link.id]))) !==
        undefined
      ) {
        continue;
      }
      throw new Error(
        "A linked item is no longer available in this workspace.",
      );
    }
  }

  async savePlan(
    workspace: WorkspaceId,
    kind: PlanKind,
    fields: PlanFields,
    existing?: RevisionRef,
  ) {
    checkPlanFields(fields);
    if (!planKinds.includes(kind)) throw new Error("Choose a plan type.");
    const saved = await this.transact(accessStores, "readwrite", async (tx) => {
      await this.recoveryWorkspace(tx, workspace);
      const store = tx.objectStore("items");
      const prior =
        existing &&
        (await this.planningRecord<Plan>(store, workspace, kind, existing));
      await this.checkPlanningLinks(tx, workspace, fields.links, prior?.links);
      const history = prior?.history ?? [];
      if (
        prior &&
        (prior.rule !== fields.rule ||
          (prior.rule === "manual" && prior.confirmed !== fields.confirmed) ||
          (prior.rule === "linked" &&
            measuredLinks(prior.links)
              .map(({ kind, id }) => kind + ":" + id)
              .sort()
              .join("/") !==
              measuredLinks(fields.links)
                .map(({ kind, id }) => kind + ":" + id)
                .sort()
                .join("/")))
      ) {
        const items = await this.planningItems(store, workspace);
        history.push({
          at: Date.now(),
          rule: prior.rule,
          links:
            prior.rule === "linked" ? measuredLinks(prior.links) : undefined,
          ...planProgress(prior, items),
        });
      }
      const plan: Plan = {
        ...fields,
        name: fields.name.trim(),
        kind,
        id: prior?.id ?? crypto.randomUUID(),
        revision: (prior?.revision ?? 0) + 1,
        history,
      };
      await request(store.put(plan, [workspace, kind, plan.id]));
      return plan;
    });
    this.committed("organization");
    return saved;
  }

  private planningItems(store: IDBObjectStore, workspace: WorkspaceId) {
    return request(
      store.getAll(IDBKeyRange.bound([workspace], [workspace, []])),
    ) as Promise<WorkspaceItem[]>;
  }

  async saveMilestone(
    workspace: WorkspaceId,
    planRef: RevisionRef & { kind: PlanKind },
    fields: MilestoneFields,
    existing?: RevisionRef,
  ) {
    checkPlanFields(fields);
    const saved = await this.transact(accessStores, "readwrite", async (tx) => {
      await this.recoveryWorkspace(tx, workspace);
      const store = tx.objectStore("items");
      const plan = await this.planningRecord<Plan>(
        store,
        workspace,
        planRef.kind,
        planRef,
      );
      if (plan.archived)
        throw new Error("Restore this plan before editing milestones.");
      const prior =
        existing &&
        (await this.planningRecord<Milestone>(
          store,
          workspace,
          "milestone",
          existing,
        ));
      if (
        prior &&
        (prior.planId !== plan.id ||
          prior.planKind !== plan.kind ||
          prior.completedAt !== undefined)
      )
        throw new Error("This milestone is unavailable for editing.");
      await this.checkPlanningLinks(tx, workspace, fields.links, prior?.links);
      const milestone: Milestone = {
        ...fields,
        name: fields.name.trim(),
        kind: "milestone",
        id: prior?.id ?? crypto.randomUUID(),
        planId: plan.id,
        planKind: plan.kind,
        revision: (prior?.revision ?? 0) + 1,
      };
      await request(
        store.put(milestone, [workspace, milestone.kind, milestone.id]),
      );
      return milestone;
    });
    this.committed("organization");
    return saved;
  }

  async completeMilestone(workspace: WorkspaceId, ref: RevisionRef) {
    await this.transact(
      ["workspaces", "items", "activity", "records"],
      "readwrite",
      async (tx) => {
        await this.recoveryWorkspace(tx, workspace);
        const store = tx.objectStore("items");
        const milestone = await this.planningRecord<Milestone>(
          store,
          workspace,
          "milestone",
          ref,
        );
        if (milestone.completedAt !== undefined) return;
        const stored = (await request(
          store.get([workspace, milestone.planKind, milestone.planId]),
        )) as PlanRecord | undefined;
        if (!stored || normalizePlan(stored).archived)
          throw new Error("Restore this plan before completing a milestone.");
        if (milestone.rule === "linked") {
          const { done, total } = linksProgress(
            milestone.links,
            await this.planningItems(store, workspace),
          );
          if (!total || done !== total)
            throw new Error("Complete the linked tasks and countdowns first.");
        }
        const zone = await this.activityZone(tx);
        const at = Date.now();
        await request(
          store.put(
            { ...milestone, completedAt: at, revision: milestone.revision + 1 },
            [workspace, "milestone", milestone.id],
          ),
        );
        await request(
          tx.objectStore("activity").add({
            id: planningActivityId("milestone", workspace, milestone.id),
            source: "milestone",
            category: "milestones",
            workspaceId: workspace,
            reference: milestone.id,
            zone,
            at,
            day: activityDay(at, zone),
            revision: 1,
            quantity: 1,
          } satisfies ActivityEvent),
        );
      },
    );
    this.committed("organization");
    this.committed("activity");
  }

  async saveTask(
    workspace: WorkspaceId,
    fields: TaskFields,
    existing?: { id: TaskId; revision: number },
  ) {
    checkTaskFields(fields);
    const saved = await this.transact(
      [...accessStores, "activity", "records"],
      "readwrite",
      async (transaction) => {
        await this.recoveryWorkspace(transaction, workspace);
        const tasks = await this.workspaceTasks(transaction, workspace);
        const byId = new Map(tasks.map((task) => [task.id, task]));
        const prior = existing && byId.get(existing.id);
        if (existing && (!prior || prior.revision !== existing.revision))
          throw new Error(
            "This task changed in another view. Reopen it before saving.",
          );
        if (fields.parentId !== prior?.parentId) {
          let parent = fields.parentId;
          const visited = new Set<TaskId>();
          while (parent) {
            if (parent === prior?.id || visited.has(parent))
              throw new Error("A task cannot be its own ancestor.");
            const record = byId.get(parent);
            if (!record)
              throw new Error(
                "Choose an existing parent task in this workspace.",
              );
            visited.add(parent);
            parent = record.parentId;
          }
        }

        const store = transaction.objectStore("items");
        const links = fields.links.filter(
          (link) =>
            !prior?.links.some(
              (old) => old.kind === link.kind && old.id === link.id,
            ),
        );
        if (links.length) {
          const allowed = await this.visibleCollections(transaction, workspace);
          const notes = links.some(({ kind }) => kind === "note")
            ? ((await request(
                transaction
                  .objectStore("notes")
                  .index("location")
                  .getAll(workspace),
              )) as NoteRecord[])
            : [];
          for (const link of links) {
            const exists =
              link.kind === "note"
                ? notes.some(
                    (note) =>
                      note.noteId === link.id &&
                      note.trashedAt === undefined &&
                      isNoteVisible(note, allowed),
                  )
                : link.kind === "folder"
                  ? allowed.has(link.id as ContainerId)
                  : (await request(
                      store.getKey([workspace, link.kind, link.id]),
                    )) !== undefined;
            if (!exists)
              throw new Error(
                "A linked item is no longer available in this workspace.",
              );
          }
        }
        const now = Date.now();
        const complete =
          fields.status === "completed" && prior?.status !== "completed";
        let task: TaskRecord = {
          ...fields,
          title: fields.title.trim(),
          kind: "task",
          id: prior?.id ?? (crypto.randomUUID() as TaskId),
          createdAt: prior?.createdAt || now,
          revision: (prior?.revision ?? 0) + 1,
          occurrence:
            (prior?.occurrence ?? 1) +
            (prior?.status === "completed" && fields.status !== "completed"
              ? 1
              : 0),
          anchors: anchorsFor(fields, prior),
          completedAt:
            fields.status === "completed"
              ? (prior?.completedAt ?? now)
              : undefined,
        };
        const ledger = transaction.objectStore("activity");
        if (prior?.status === "completed" && fields.status !== "completed")
          await request(
            ledger.delete(taskActivityId(workspace, task.id, prior.occurrence)),
          );
        if (complete) {
          const event: TaskCompletion = {
            kind: "task-completion",
            id: crypto.randomUUID(),
            taskId: task.id,
            occurrence: task.occurrence,
            completedAt: now,
            previousStatus:
              prior?.status === undefined || prior.status === "completed"
                ? "todo"
                : prior.status,
            source: "status",
            due: task.due,
            deadline: task.deadline,
            recurring: Boolean(task.repeat),
          };
          if (task.repeat) task = nextOccurrence(task);
          await request(store.add(event, [workspace, event.kind, event.id]));
          await request(
            ledger.add(
              taskActivity(
                workspace,
                event,
                await this.activityZone(transaction),
              ),
            ),
          );
        }
        await request(
          store[prior ? "put" : "add"](task, [workspace, "task", task.id]),
        );
        return task;
      },
    );
    this.committed("tasks");
    return saved;
  }

  async deleteTask(workspace: WorkspaceId, id: TaskId, revision: number) {
    await this.transact(
      ["workspaces", "items", "activity"],
      "readwrite",
      async (transaction) => {
        await this.recoveryWorkspace(transaction, workspace);
        const tasks = await this.workspaceTasks(transaction, workspace);
        if (tasks.find((task) => task.id === id)?.revision !== revision)
          throw new Error(
            "This task changed in another view. Reopen it before deleting.",
          );
        const children = new Map<TaskId, TaskId[]>();
        for (const task of tasks) {
          if (!task.parentId) continue;
          const siblings = children.get(task.parentId) ?? [];
          siblings.push(task.id);
          children.set(task.parentId, siblings);
        }
        const remove = new Set([id]);
        for (const taskId of remove) {
          for (const child of children.get(taskId) ?? []) remove.add(child);
        }
        const store = transaction.objectStore("items");
        await Promise.all(
          [...remove].flatMap((taskId) => [
            request(store.delete([workspace, "task", taskId])),
            this.removeActivity(
              transaction,
              "task",
              taskActivityKey(workspace, taskId),
            ),
          ]),
        );
      },
    );
    this.committed("tasks");
  }

  dueTaskReminders(now: number) {
    return this.transact(
      ["workspaces", "items"],
      "readonly",
      async (transaction) => {
        const workspaces = (await request(
          transaction.objectStore("workspaces").getAll(),
        )) as LocalWorkspace[];
        const results = await Promise.all(
          workspaces.filter(isWorkspaceVisible).map(async ({ id }) => {
            const tasks = await this.workspaceTasks(transaction, id);
            return tasks
              .filter(
                (task) =>
                  task.status !== "completed" &&
                  task.reminder &&
                  task.reminder.at <= now,
              )
              .map((task) => ({ workspace: id, task }));
          }),
        );
        return results.flat();
      },
    );
  }

  claimTaskReminder(
    workspace: WorkspaceId,
    id: TaskId,
    occurrence: number,
    at: number,
  ) {
    return this.transact(
      ["workspaces", "items", "records"],
      "readwrite",
      async (transaction) => {
        await this.recoveryWorkspace(transaction, workspace);
        const stored = (await request(
          transaction.objectStore("items").get([workspace, "task", id]),
        )) as TaskRecord | LegacyTask | undefined;
        const task = stored && normalizeTask(stored);
        if (
          !task ||
          task.status === "completed" ||
          task.occurrence !== occurrence ||
          task.reminder?.at !== at ||
          at > Date.now()
        )
          return false;
        const store = transaction.objectStore("records");
        const key = ["device-task-notification", workspace, id];
        const token = occurrence + ":" + at;
        if ((await request(store.get(key))) === token) return false;
        await request(store.put(token, key));
        return true;
      },
    );
  }

  listItems(workspace: WorkspaceId) {
    return this.transact(["items"], "readonly", async (transaction) => {
      const range = IDBKeyRange.bound([workspace], [workspace, []]);
      const items: WorkspaceItem[] = await request(
        transaction.objectStore("items").getAll(range),
      );
      return items;
    });
  }

  async deleteItem(workspace: WorkspaceId, item: WorkspaceItem) {
    if (item.kind === "learning")
      throw new Error("Use the learning save command.");
    if (item.kind === "academic")
      throw new Error("Use the academic save command.");
    if (
      item.kind === "habit" ||
      item.kind === "habit-entry" ||
      item.kind === "milestone" ||
      item.kind === "goal" ||
      item.kind === "roadmap" ||
      item.kind === "project"
    )
      throw new Error("Use Planning to manage this record.");
    if (item.kind === "countdown")
      return this.deleteCountdown(workspace, normalizeCountdown(item));
    await this.transact(
      ["items", "notes"],
      "readwrite",
      async (transaction) => {
        const items = transaction.objectStore("items");
        if (item.kind === "folder" || item.kind === "notebook") {
          const range = IDBKeyRange.bound(
            [workspace, "folder"],
            [workspace, "folder", []],
          );
          const [folders, notes] = await Promise.all([
            request(items.getAll(range)) as Promise<WorkspaceItem[]>,
            request(
              transaction
                .objectStore("notes")
                .index("location")
                .getAll(workspace),
            ) as Promise<NoteRecord[]>,
          ]);
          if (
            folders.some(
              (folder) =>
                folder.kind === "folder" && folder.parentId === item.id,
            ) ||
            notes.some((note) => note.containerId === item.id)
          )
            throw new Error(
              "Move its notes and subfolders before deleting this collection.",
            );
        }
        await request(items.delete([workspace, item.kind, item.id]));
      },
    );
    this.committed("organization");
  }

  private async recoveryWorkspace(
    transaction: IDBTransaction,
    workspace: WorkspaceId,
  ) {
    const record = (await request(
      transaction.objectStore("workspaces").index("id").get(workspace),
    )) as LocalWorkspace | undefined;
    if (!record || !isWorkspaceVisible(record))
      throw new DOMException("This workspace is unavailable.", "NotFoundError");
    return record;
  }

  private async visibleCollections(
    transaction: IDBTransaction,
    workspace: WorkspaceId,
  ) {
    const store = transaction.objectStore("items");
    const read = (kind: Collection["kind"]) =>
      request(
        store.getAll(
          IDBKeyRange.bound([workspace, kind], [workspace, kind, []]),
        ),
      ) as Promise<Collection[]>;
    const [folders, notebooks] = await Promise.all([
      read("folder"),
      read("notebook"),
    ]);
    return searchableCollections([...folders, ...notebooks]);
  }

  private async recoveryNote(transaction: IDBTransaction, ref: NoteRef) {
    const note = (await request(
      transaction.objectStore("notes").get([ref.workspaceId, ref.noteId]),
    )) as NoteRecord | undefined;
    if (!note)
      throw new DOMException("This note is unavailable.", "NotFoundError");
    const location = note.locationWorkspaceId ?? note.workspaceId;
    const workspace = await this.recoveryWorkspace(transaction, location);
    if (
      !isNoteVisible(note, await this.visibleCollections(transaction, location))
    )
      throw new DOMException("This note is unavailable.", "NotFoundError");
    return { note, policy: workspace.retention ?? defaultRecoveryPolicy };
  }

  private async writeLifecycle(
    transaction: IDBTransaction,
    { workspaceId, noteId, locationWorkspaceId }: NoteRecord,
    state: NoteLifecycleMarker["state"],
    changedAt: number,
  ) {
    const store = transaction.objectStore("lifecycle");
    const prior = (await request(store.get([workspaceId, noteId]))) as
      NoteLifecycleMarker | undefined;
    if (prior?.state === "deleted")
      throw new DOMException("This note is unavailable.", "NotFoundError");
    await request(
      store.put({
        workspaceId,
        noteId,
        locationWorkspaceId: locationWorkspaceId ?? workspaceId,
        operationId: crypto.randomUUID(),
        generation: (prior?.generation ?? 0) + 1,
        state,
        changedAt,
      } satisfies NoteLifecycleMarker),
    );
  }

  async setNoteTrashed(ref: NoteRef, trashedAt: number | undefined) {
    const changed = await this.transact(
      [...accessStores, "lifecycle"],
      "readwrite",
      async (transaction) => {
        const { note } = await this.recoveryNote(transaction, ref);
        if ((note.trashedAt === undefined) === (trashedAt === undefined))
          return false;
        if (trashedAt === undefined) delete note.trashedAt;
        else note.trashedAt = trashedAt;
        await this.writeLifecycle(
          transaction,
          note,
          trashedAt === undefined ? "active" : "trashed",
          trashedAt ?? Date.now(),
        );
        await request(transaction.objectStore("notes").put(note));
        return true;
      },
    );
    if (changed) this.committed("notes");
  }

  private versions(transaction: IDBTransaction, ref: NoteRef) {
    return request(
      transaction
        .objectStore("versions")
        .index("note")
        .getAll([ref.workspaceId, ref.noteId]),
    ) as Promise<StoredVersion[]>;
  }

  listNoteVersions(ref: NoteRef) {
    return this.transact(
      [...accessStores, "versions"],
      "readonly",
      async (transaction) => {
        await this.recoveryNote(transaction, ref);
        return (await this.versions(transaction, ref))
          .sort((a, b) => b.sequence - a.sequence)
          .map(({ id, sequence, createdAt, kind, restoredFrom, document }) => ({
            id,
            sequence,
            createdAt,
            kind,
            restoredFrom,
            document,
          }));
      },
    );
  }

  async saveNoteVersion(ref: NoteRef, command: NoteVersionCommand) {
    const saved = await this.transact(
      [...accessStores, "versions", "updates"],
      "readwrite",
      async (transaction) => {
        const { note } = await this.recoveryNote(transaction, ref);
        if (note.trashedAt !== undefined) {
          if (command.kind === "automatic") return false;
          throw new Error("Restore this note from Trash first.");
        }
        const { workspaceId, noteId } = note;
        const store = transaction.objectStore("versions");
        const latestEntry = await request(
          store
            .index("sequence")
            .openCursor(
              IDBKeyRange.bound(
                [workspaceId, noteId, 0],
                [workspaceId, noteId, []],
              ),
              "prev",
            ),
        );
        const latest = latestEntry?.value as StoredVersion | undefined;
        const now = Date.now();
        if (
          command.kind === "automatic" &&
          latest &&
          now - latest.createdAt < 5 * 60 * 1000
        )
          return false;

        const updates = transaction.objectStore("updates");
        const journal = (await request(
          updates.index("note").getAll([workspaceId, noteId]),
        )) as StoredUpdate[];
        let sequence = latest?.sequence ?? 0;
        const add = (
          kind: NoteVersion["kind"],
          document: Uint8Array,
          restoredFrom?: string,
        ) =>
          request(
            store.add({
              workspaceId,
              noteId,
              id: crypto.randomUUID(),
              sequence: ++sequence,
              createdAt: now,
              kind,
              document,
              restoredFrom,
            } satisfies StoredVersion),
          );
        const sameAsLatest = (document: Uint8Array) =>
          latest?.document.length === document.length &&
          document.every((byte, index) => latest.document[index] === byte);

        if (command.kind === "restore") {
          const source = (await request(
            store.get([workspaceId, noteId, command.versionId]),
          )) as StoredVersion | undefined;
          if (!source) throw new Error("That version is no longer available.");
          const { before, after, change } = command.restore(
            journal,
            source.document,
          );
          if (!sameAsLatest(before)) await add("before-restore", before);
          await Promise.all([
            add("restored", after, source.id),
            request(
              updates.add({
                ref: { workspaceId, noteId },
                workspaceId,
                noteId,
                updateId: crypto.randomUUID(),
                bytes: change,
              } satisfies StoredUpdate),
            ),
            request(
              transaction.objectStore("notes").put({
                ...note,
                modifiedAt: Math.max(note.modifiedAt ?? note.createdAt, now),
              }),
            ),
          ]);
          return true;
        }

        const document = command.capture(journal);
        if (sameAsLatest(document)) return false;
        await add(command.kind, document);
        return true;
      },
    );
    if (saved)
      this.committed(command.kind === "restore" ? "updates" : "history");
    return saved;
  }

  async setRecoveryPolicy(workspace: WorkspaceId, policy: RecoveryPolicy) {
    for (const days of [policy.historyDays, policy.trashDays]) {
      if (days !== null && (!Number.isInteger(days) || days < 1 || days > 3650))
        throw new Error("Use a retention period from 1 to 3650 days.");
    }
    if (
      policy.attachmentCleanup !== "keep" &&
      policy.attachmentCleanup !== "remove-unreferenced"
    )
      throw new Error("Choose how to handle unused attachments.");
    await this.transact(["workspaces"], "readwrite", async (transaction) => {
      const prior = await this.recoveryWorkspace(transaction, workspace);
      const store = transaction.objectStore("workspaces");
      const key = await request(store.index("id").getKey(workspace));
      await request(store.put({ ...prior, retention: policy }, key));
    });
    this.committed("organization");
  }

  private async purgeNote(
    transaction: IDBTransaction,
    note: NoteRecord,
    policy: RecoveryPolicy,
    now: number,
  ) {
    const { workspaceId, noteId } = note;
    const key = [workspaceId, noteId];
    await this.writeLifecycle(transaction, note, "deleted", now);
    await this.removeActivity(transaction, "note", noteId);
    const versions = transaction.objectStore("versions");
    const updates = transaction.objectStore("updates");
    const items = transaction.objectStore("items");
    const [versionKeys, updateKeys, attachments] = await Promise.all([
      request(versions.index("note").getAllKeys(key)),
      request(updates.index("note").getAllKeys(key)),
      request(
        items.getAll(
          IDBKeyRange.bound(
            [workspaceId, "attachment"],
            [workspaceId, "attachment", []],
          ),
        ),
      ) as Promise<Extract<WorkspaceItem, { kind: "attachment" }>[]>,
    ]);
    const removed = attachments.filter(
      (attachment) => attachment.noteId === noteId,
    );
    const referenced = new Set(
      attachments
        .filter((attachment) => attachment.noteId !== noteId)
        .map(({ blobId }) => blobId),
    );
    const unused = new Set(
      removed.map(({ blobId }) => blobId).filter((id) => !referenced.has(id)),
    );
    await Promise.all([
      ...versionKeys.map((id) => request(versions.delete(id))),
      ...updateKeys.map((id) => request(updates.delete(id))),
      ...removed.map(({ id }) =>
        request(items.delete([workspaceId, "attachment", id])),
      ),
      ...(policy.attachmentCleanup === "remove-unreferenced"
        ? [...unused].map((id) =>
            request(transaction.objectStore("blobs").delete([workspaceId, id])),
          )
        : []),
      request(
        transaction
          .objectStore("records")
          .delete([workspaceId, noteBackupKey(noteId)]),
      ),
      request(transaction.objectStore("notes").delete(key)),
    ]);
    return versionKeys.length;
  }

  async permanentlyDeleteNote(ref: NoteRef) {
    await this.transact(
      [...recoveryStores, "activity"],
      "readwrite",
      async (transaction) => {
        const { note, policy } = await this.recoveryNote(transaction, ref);
        if (note.trashedAt === undefined)
          throw new Error(
            "Move the note to Trash before deleting it permanently.",
          );
        await this.purgeNote(transaction, note, policy, Date.now());
      },
    );
    this.committed("notes");
  }

  async applyRecoveryPolicy(workspace: WorkspaceId, automatic = false) {
    const result = await this.transact(
      [...recoveryStores, "activity"],
      "readwrite",
      async (transaction) => {
        const { retention = defaultRecoveryPolicy } =
          await this.recoveryWorkspace(transaction, workspace);
        const result = { notes: 0, versions: 0 };
        const now = Date.now();
        if (automatic) {
          const restoredAt = (await request(
            transaction.objectStore("records").get(restoreReceiptKey),
          )) as number | undefined;
          if (restoredAt !== undefined && now - restoredAt < dayMs)
            return result;
        }
        const allowed = await this.visibleCollections(transaction, workspace);
        const records = (await request(
          transaction.objectStore("notes").index("location").getAll(workspace),
        )) as NoteRecord[];
        const visible = records.filter((note) => isNoteVisible(note, allowed));
        for (const note of visible) {
          if (
            note.trashedAt !== undefined &&
            retention.trashDays !== null &&
            note.trashedAt <= now - retention.trashDays * dayMs
          ) {
            result.versions += await this.purgeNote(
              transaction,
              note,
              retention,
              now,
            );
            result.notes++;
          }
        }
        if (retention.historyDays !== null) {
          const store = transaction.objectStore("versions");
          const eligible = new Map(
            visible.map((note) => [note.noteId, note.workspaceId]),
          );
          const expired = await request(
            store
              .index("createdAt")
              .getAllKeys(
                IDBKeyRange.upperBound(now - retention.historyDays * dayMs),
              ),
          );
          const keys = expired.filter((key) => {
            const [origin, id] = key as [
              WorkspaceId,
              NoteRef["noteId"],
              string,
            ];
            return eligible.get(id) === origin;
          });
          await Promise.all(keys.map((key) => request(store.delete(key))));
          result.versions += keys.length;
        }
        return result;
      },
    );
    if (result.notes || result.versions)
      this.committed(result.notes ? "notes" : "history");
    return result;
  }

  load(ref: NoteRef) {
    return this.transact(
      ["notes", "updates"],
      "readonly",
      async (transaction) => {
        const key = [ref.workspaceId, ref.noteId];
        const [note, updates] = await Promise.all([
          request(transaction.objectStore("notes").getKey(key)),
          request(
            transaction.objectStore("updates").index("note").getAll(key),
          ) as Promise<StoredUpdate[]>,
        ]);
        if (note === undefined)
          throw new DOMException("This note is unavailable.", "NotFoundError");
        return { updates };
      },
    );
  }

  async append(update: DocumentUpdate) {
    const { workspaceId, noteId } = update.ref;
    await this.transact(
      ["notes", "updates", "activity", "records"],
      "readwrite",
      async (transaction) => {
        const notes = transaction.objectStore("notes");
        const updates = transaction.objectStore("updates");
        const [note, existing] = await Promise.all([
          request(notes.get([workspaceId, noteId])) as Promise<
            NoteRecord | undefined
          >,
          request(updates.getKey([workspaceId, noteId, update.updateId])),
        ]);
        if (note === undefined)
          throw new DOMException("This note is unavailable.", "NotFoundError");
        if (existing === undefined && note.trashedAt !== undefined)
          throw new Error("This note is in Trash. Restore it before saving.");
        if (existing === undefined) {
          const now = Date.now();
          await this.recordWrittenActivity(
            transaction,
            note,
            now,
            update.bytes,
            () =>
              request(
                updates.index("note").getAll([workspaceId, noteId]),
              ) as Promise<StoredUpdate[]>,
          );
          await Promise.all([
            request(
              notes.put({
                ...note,
                modifiedAt: Math.max(note.modifiedAt ?? note.createdAt, now),
              }),
            ),
            request(
              updates.add({
                ...update,
                workspaceId,
                noteId,
              } satisfies StoredUpdate),
            ),
          ]);
        }
      },
    );
    this.committed("updates");
  }

  private get<T>(store: Store, key: IDBValidKey) {
    return this.transact(
      [store],
      "readonly",
      (transaction) =>
        request(transaction.objectStore(store).get(key)) as Promise<
          T | undefined
        >,
    );
  }

  private async putValue(store: Store, key: IDBValidKey, value: unknown) {
    await this.transact([store], "readwrite", (transaction) =>
      request(transaction.objectStore(store).put(value, key)),
    );
  }

  readRecord(workspace: WorkspaceId, key: string) {
    return this.get<Uint8Array>("records", [workspace, key]);
  }

  writeRecord(workspace: WorkspaceId, key: string, bytes: Uint8Array) {
    return this.putValue("records", [workspace, key], bytes);
  }

  writeNoteBackupReceipt(ref: NoteRef, bytes: Uint8Array) {
    return this.transact(
      ["notes", "records"],
      "readwrite",
      async (transaction) => {
        const { workspaceId, noteId } = ref;
        if (
          (await request(
            transaction.objectStore("notes").getKey([workspaceId, noteId]),
          )) === undefined
        )
          throw new DOMException("This note is unavailable.", "NotFoundError");
        await request(
          transaction
            .objectStore("records")
            .put(bytes, [workspaceId, noteBackupKey(noteId)]),
        );
      },
    );
  }

  readItem(workspace: WorkspaceId, kind: WorkspaceItem["kind"], id: string) {
    return this.get<WorkspaceItem>("items", [workspace, kind, id]);
  }

  async createItem(workspace: WorkspaceId, item: NewWorkspaceItem) {
    if (item.kind === "learning")
      throw new Error("Use the learning save command.");
    if (item.kind === "academic")
      throw new Error("Use the academic save command.");
    if (
      item.kind === "habit" ||
      item.kind === "habit-entry" ||
      item.kind === "milestone" ||
      item.kind === "goal" ||
      item.kind === "roadmap" ||
      (item.kind === "project" && "revision" in item)
    )
      throw new Error("Use the planning save command.");
    if (item.kind === "countdown")
      throw new Error("Use the countdown save command.");
    const record = { ...item, id: crypto.randomUUID() } as WorkspaceItem;
    await this.saveItem(workspace, record, "add");
    this.committed("organization");
    return record;
  }

  async writeItem(workspace: WorkspaceId, item: WorkspaceItem) {
    if (item.kind === "learning")
      throw new Error("Use the learning save command.");
    if (item.kind === "academic")
      throw new Error("Use the academic save command.");
    if (
      item.kind === "habit" ||
      item.kind === "habit-entry" ||
      item.kind === "milestone" ||
      item.kind === "goal" ||
      item.kind === "roadmap" ||
      item.kind === "project"
    )
      throw new Error("Use the planning save command.");
    if (item.kind === "countdown")
      throw new Error("Use the countdown save command.");
    await this.saveItem(workspace, item, "put");
    this.committed("organization");
  }

  private async saveItem(
    workspace: WorkspaceId,
    item: WorkspaceItem,
    operation: "add" | "put",
  ) {
    const stores: Store[] =
      item.kind === "attachment"
        ? ["items", "notes", "blobs"]
        : ["items", "workspaces"];
    await this.transact(stores, "readwrite", async (transaction) => {
      if (item.kind === "attachment") {
        const [note, blob] = await Promise.all([
          request(
            transaction.objectStore("notes").getKey([workspace, item.noteId]),
          ),
          request(
            transaction.objectStore("blobs").getKey([workspace, item.blobId]),
          ),
        ]);
        if (note === undefined || blob === undefined) {
          throw new DOMException(
            "The note or staged file is unavailable.",
            "NotFoundError",
          );
        }
      }
      if (item.kind !== "attachment") {
        await this.checkDestination(
          transaction,
          workspace,
          item.kind === "folder" ? item.parentId : undefined,
        );
      }
      const store = transaction.objectStore("items");
      if (item.kind === "folder" && item.parentId && operation === "put") {
        const existing = (await request(
          store.get([workspace, item.kind, item.id]),
        )) as WorkspaceItem | undefined;
        if (existing?.kind === "folder" && existing.parentId !== item.parentId)
          throw new Error("Folder parent cannot change here.");
      }
      await request(store[operation](item, [workspace, item.kind, item.id]));
    });
  }

  async put(workspace: WorkspaceId, bytes: Uint8Array, mediaType: string) {
    const id = crypto.randomUUID() as BlobId;
    await this.putValue("blobs", [workspace, id], { bytes, mediaType });
    return id;
  }

  async read(workspace: WorkspaceId, id: BlobId) {
    const blob = await this.get<{ bytes: Uint8Array }>("blobs", [
      workspace,
      id,
    ]);
    if (!blob)
      throw new DOMException("This file is unavailable.", "NotFoundError");
    return blob.bytes;
  }

  async remove(workspace: WorkspaceId, id: BlobId) {
    await this.transact(
      ["items", "blobs"],
      "readwrite",
      async (transaction) => {
        const attachmentKeys = IDBKeyRange.bound(
          [workspace, "attachment"],
          [workspace, "attachment", []],
        );
        const attachments: WorkspaceItem[] = await request(
          transaction.objectStore("items").getAll(attachmentKeys),
        );
        if (
          attachments.some(
            (item) => item.kind === "attachment" && item.blobId === id,
          )
        ) {
          throw new DOMException(
            "This file is still attached to a note.",
            "InvalidStateError",
          );
        }
        await request(transaction.objectStore("blobs").delete([workspace, id]));
      },
    );
  }
}
