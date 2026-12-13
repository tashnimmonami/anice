import type { Learning } from "../domain/learning";
import type { Academic } from "./student";
import type { Habit, HabitEntry, Milestone, PlanRecord } from "./planning";
import type { CountdownRecord } from "./countdowns";
import type { LegacyTask, TaskCompletion, TaskRecord, TaskView } from "./tasks";

// Stable storage identities must never depend on a note title or the product name.
export type WorkspaceId = string & { readonly __kind: "WorkspaceId" };
export type NoteId = string & { readonly __kind: "NoteId" };
export type BlobId = string & { readonly __kind: "BlobId" };
export interface NoteRef {
  workspaceId: WorkspaceId;
  noteId: NoteId;
}
export interface DocumentUpdate {
  ref: NoteRef;
  updateId: string;
  bytes: Uint8Array;
}

export type NotebookId = string & { readonly __kind: "NotebookId" };
export type SmartFolderId = string & { readonly __kind: "SmartFolderId" };
export type TemplateId = string & { readonly __kind: "TemplateId" };
export type FolderId = string & { readonly __kind: "FolderId" };
export type TaskId = string & { readonly __kind: "TaskId" };
export type AttachmentId = string & { readonly __kind: "AttachmentId" };

export type ContainerId = NotebookId | FolderId;

export interface WorkspacePreferences {
  view: "list" | "gallery";
  sort: "title" | "created" | "modified";
  direction: "ascending" | "descending";
  pinsFirst: boolean;
}

export interface LocalWorkspace {
  id: WorkspaceId;
  name?: string;
  preferences?: Partial<WorkspacePreferences>;
  vaultState?: "locked" | "unlocked";
  retention?: RecoveryPolicy;
}

export interface RecoveryPolicy {
  historyDays: number | null;
  trashDays: number | null;
  attachmentCleanup: "remove-unreferenced" | "keep";
}

export const defaultRecoveryPolicy: RecoveryPolicy = {
  historyDays: 90,
  trashDays: null,
  attachmentCleanup: "remove-unreferenced",
};

export interface NoteVersion {
  id: string;
  sequence: number;
  createdAt: number;
  kind: "automatic" | "manual" | "before-restore" | "restored";
  restoredFrom?: string;
  document: Uint8Array;
}

export interface NoteLifecycleMarker extends NoteRef {
  locationWorkspaceId: WorkspaceId;
  operationId: string;
  generation: number;
  state: "trashed" | "active" | "deleted";
  changedAt: number;
}

export const noteBackupKey = (noteId: NoteId) => "note-backup-v1:" + noteId;

export interface NoteOrganization {
  locationWorkspaceId?: WorkspaceId;
  containerId?: ContainerId;
  tags?: string[];
  pinned?: boolean;
  favorite?: boolean;
  archived?: boolean;
  inbox?: boolean;
  revisitAt?: number | null;
}

export interface SmartFilter {
  tags: string[];
  tagMode: "all" | "any";
  dateField: "created" | "modified";
  from?: string;
  through?: string;
  statuses: ("pinned" | "favorite" | "archived" | "inbox")[];
}

export interface NoteRecord extends NoteRef, NoteOrganization {
  createdAt: number;
  trashedAt?: number;
  modifiedAt?: number;
  dailyDate?: string;
  vaultState?: "locked" | "unlocked";
}

export type WorkspaceItem =
  | {
      kind: "notebook";
      id: NotebookId;
      name: string;
      vaultState?: "locked" | "unlocked";
    }
  | {
      kind: "folder";
      id: FolderId;
      name: string;
      parentId?: ContainerId;
      vaultState?: "locked" | "unlocked";
    }
  | {
      kind: "smart-folder";
      id: SmartFolderId;
      name: string;
      filter: SmartFilter;
    }
  | { kind: "template"; id: TemplateId; name: string; document: Uint8Array }
  | TaskRecord
  | LegacyTask
  | TaskCompletion
  | TaskView
  | PlanRecord
  | Habit
  | HabitEntry
  | Milestone
  | CountdownRecord
  | Learning
  | Academic
  | {
      kind: "attachment";
      id: AttachmentId;
      noteId: NoteId;
      blobId: BlobId;
      name: string;
    };

export type NewWorkspaceItem = {
  [Kind in WorkspaceItem["kind"]]: Omit<
    Extract<WorkspaceItem, { kind: Kind }>,
    "id"
  >;
}[WorkspaceItem["kind"]];

export type WorkspaceSearchResult = {
  id: string;
  kind: "note" | "notebook" | "folder";
  title: string;
  excerpt: string;
  href: string;
};
