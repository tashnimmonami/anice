import type { Learning } from "../domain/learning";
import type { Academic, AcademicDraft } from "../domain/student";
import type {
  Habit,
  HabitFields,
  HabitState,
  Milestone,
  MilestoneFields,
  Plan,
  PlanFields,
  PlanKind,
  RevisionRef,
} from "../domain/planning";
import type {
  ActivityArchive,
  ActivityEvent,
  ActivityRef,
  FocusActivityCorrection,
  ManualActivity,
} from "../domain/activity";
import type {
  CountdownFields,
  CountdownRef,
  Countdown,
  CountdownWidgetPort,
} from "../domain/countdowns";
import type {
  BlobId,
  ContainerId,
  NoteOrganization,
  WorkspacePreferences,
  DocumentUpdate,
  LocalWorkspace,
  NewWorkspaceItem,
  NoteRecord,
  NoteVersion,
  RecoveryPolicy,
  WorkspaceItem,
  NoteRef,
  WorkspaceId,
  WorkspaceSearchResult,
  TaskId,
} from "../domain/workspace";
import type { TaskFields, TaskRecord } from "../domain/tasks";
import type { PortableWorkspace } from "../domain/portableWorkspace";

import type { TimerPort } from "../domain/timing";

// Adapters must pass the durability and permission checks for their platform.

export type StorageChange =
  | "notes"
  | "updates"
  | "organization"
  | "history"
  | "tasks"
  | "timing"
  | "activity";

export type NoteVersionCommand =
  | {
      kind: "automatic" | "manual";
      capture(updates: readonly DocumentUpdate[]): Uint8Array;
    }
  | {
      kind: "restore";
      versionId: string;
      restore(
        updates: readonly DocumentUpdate[],
        source: Uint8Array,
      ): { before: Uint8Array; change: Uint8Array; after: Uint8Array };
    };

export interface StoragePort extends TimerPort, CountdownWidgetPort {
  saveHabit(
    workspace: WorkspaceId,
    fields: HabitFields,
    existing?: RevisionRef,
  ): Promise<Habit>;
  setHabitEntry(
    workspace: WorkspaceId,
    habit: RevisionRef,
    date: string,
    state: HabitState | undefined,
    expectedRevision: number,
  ): Promise<void>;
  savePlan(
    workspace: WorkspaceId,
    kind: PlanKind,
    fields: PlanFields,
    existing?: RevisionRef,
  ): Promise<Plan>;
  saveMilestone(
    workspace: WorkspaceId,
    plan: RevisionRef & { kind: PlanKind },
    fields: MilestoneFields,
    existing?: RevisionRef,
  ): Promise<Milestone>;
  completeMilestone(
    workspace: WorkspaceId,
    milestone: RevisionRef,
  ): Promise<void>;
  saveLearning(workspace: WorkspaceId, state: Learning): Promise<void>;
  saveAcademic(
    workspace: WorkspaceId,
    fields: AcademicDraft,
    existing?: { id: string; revision: number },
  ): Promise<Academic>;
  readPlanningActivity(workspace: WorkspaceId): Promise<ActivityEvent[]>;
  readActivity(year: number): Promise<ActivityArchive>;
  setActivityZone(zone: string): Promise<void>;
  saveManualActivity(
    id: string,
    fields: ManualActivity,
    revision?: number,
  ): Promise<ActivityEvent>;
  deleteManualActivity(ref: ActivityRef): Promise<void>;
  correctFocusActivity(
    ref: ActivityRef,
    fields: FocusActivityCorrection,
  ): Promise<void>;
  saveCountdown(
    workspace: WorkspaceId,
    fields: CountdownFields,
    existing?: CountdownRef,
  ): Promise<Countdown>;
  deleteCountdown(
    workspace: WorkspaceId,
    existing: CountdownRef,
  ): Promise<void>;
  countdownWidgetGrant(
    workspace: WorkspaceId,
    id: string,
  ): Promise<string | undefined>;
  configureCountdownWidget(
    workspace: WorkspaceId,
    existing: CountdownRef,
    enabled: boolean,
  ): Promise<void>;
  saveTask(
    workspace: WorkspaceId,
    fields: TaskFields,
    existing?: { id: TaskId; revision: number },
  ): Promise<TaskRecord>;
  deleteTask(
    workspace: WorkspaceId,
    id: TaskId,
    revision: number,
  ): Promise<void>;
  dueTaskReminders(
    now: number,
  ): Promise<{ workspace: WorkspaceId; task: TaskRecord }[]>;
  claimTaskReminder(
    workspace: WorkspaceId,
    id: TaskId,
    occurrence: number,
    at: number,
  ): Promise<boolean>;
  readPortableWorkspace(): Promise<PortableWorkspace>;
  restorePortableWorkspace(snapshot: PortableWorkspace): Promise<WorkspaceId>;
  openPersonalWorkspace(): Promise<LocalWorkspace>;
  listNotes(workspace: WorkspaceId): Promise<readonly NoteRecord[]>;
  listAllNotes(): Promise<readonly NoteRecord[]>;
  readWorkspaceNoteProjection<T>(
    workspace: WorkspaceId,
    project: (note: NoteRecord, updates: readonly DocumentUpdate[]) => T,
    signal: AbortSignal,
  ): Promise<{ notes: T[]; items: readonly WorkspaceItem[] }>;
  listWorkspaces(): Promise<readonly LocalWorkspace[]>;
  createWorkspace(name: string): Promise<LocalWorkspace>;
  updateWorkspace(
    workspace: WorkspaceId,
    changes: { name?: string; preferences?: Partial<WorkspacePreferences> },
  ): Promise<void>;
  createNote(
    note: NoteRecord,
    initialUpdate: DocumentUpdate,
    written?: boolean,
  ): Promise<NoteRecord>;
  updateNoteOrganization(
    ref: NoteRef,
    changes: Pick<
      NoteOrganization,
      "tags" | "pinned" | "favorite" | "archived" | "inbox" | "revisitAt"
    >,
  ): Promise<void>;
  moveNotes(
    refs: readonly NoteRef[],
    workspace: WorkspaceId,
    container?: ContainerId,
  ): Promise<void>;
  listItems(workspace: WorkspaceId): Promise<readonly WorkspaceItem[]>;
  deleteItem(workspace: WorkspaceId, item: WorkspaceItem): Promise<void>;
  setNoteTrashed(ref: NoteRef, trashedAt: number | undefined): Promise<void>;
  listNoteVersions(ref: NoteRef): Promise<readonly NoteVersion[]>;
  saveNoteVersion(ref: NoteRef, command: NoteVersionCommand): Promise<boolean>;
  setRecoveryPolicy(
    workspace: WorkspaceId,
    policy: RecoveryPolicy,
  ): Promise<void>;
  applyRecoveryPolicy(
    workspace: WorkspaceId,
    automatic?: boolean,
  ): Promise<{ notes: number; versions: number }>;
  permanentlyDeleteNote(ref: NoteRef): Promise<void>;
  /** Notify after a local commit, including writes from another tab. */
  subscribe(
    listener: (change: StorageChange, remote: boolean) => void,
  ): () => void;
  readItem(
    workspace: WorkspaceId,
    kind: WorkspaceItem["kind"],
    id: string,
  ): Promise<WorkspaceItem | undefined>;
  createItem(
    workspace: WorkspaceId,
    item: NewWorkspaceItem,
  ): Promise<WorkspaceItem>;
  writeItem(workspace: WorkspaceId, item: WorkspaceItem): Promise<void>;
  load(
    ref: NoteRef,
  ): Promise<{ snapshot?: Uint8Array; updates: readonly DocumentUpdate[] }>;
  /** Resolve after durable, idempotent commit. */
  append(update: DocumentUpdate): Promise<void>;
  readRecord(
    workspace: WorkspaceId,
    key: string,
  ): Promise<Uint8Array | undefined>;
  writeRecord(
    workspace: WorkspaceId,
    key: string,
    bytes: Uint8Array,
  ): Promise<void>;
  writeNoteBackupReceipt(ref: NoteRef, bytes: Uint8Array): Promise<void>;
}
export interface BlobPort {
  put(
    workspace: WorkspaceId,
    bytes: Uint8Array,
    mediaType: string,
  ): Promise<BlobId>;
  read(workspace: WorkspaceId, id: BlobId): Promise<Uint8Array>;
  remove(workspace: WorkspaceId, id: BlobId): Promise<void>;
}
export interface SearchPort {
  query(
    workspace: WorkspaceId,
    text: string,
  ): Promise<readonly WorkspaceSearchResult[]>;
  rebuild(workspace: WorkspaceId): Promise<void>;
}
export type Identity =
  { kind: "local" } | { kind: "connected"; accountId: string };
export interface IdentityPort {
  current(): Promise<Identity>;
  connect(): Promise<Identity>;
  disconnect(): Promise<void>;
}
export interface SyncPort {
  /** Requires workspace opt-in. Resolve only after encrypted delivery is acknowledged. */
  send(update: DocumentUpdate): Promise<void>;
  receive(
    workspace: WorkspaceId,
    checkpoint: string | undefined,
    signal: AbortSignal,
  ): AsyncIterable<{ update: DocumentUpdate; checkpoint: string }>;
  pause(workspace: WorkspaceId): Promise<void>;
}
export interface AiProviderPort {
  describe(): Promise<{
    location: "device" | "external";
    model: string;
    contextLimit: number;
    supportsTools: boolean;
  }>;
  generate(
    input: { prompt: string; approvedExcerpts: readonly string[] },
    signal: AbortSignal,
  ): AsyncIterable<
    | { kind: "text"; text: string }
    | { kind: "proposedTool"; name: string; args: unknown }
  >;
}
export interface NotificationPort {
  permission(): Promise<"unsupported" | "prompt" | "granted" | "denied">;
  requestPermission(): Promise<void>;
  schedule(id: string, timeMs: number, message: string): Promise<void>;
  cancel(id: string): Promise<void>;
}
export interface ClockPort {
  wallTimeMs(): number;
  monotonicTimeMs(): number;
}
