import type {
  BlobId,
  DocumentUpdate,
  LocalWorkspace,
  NoteLifecycleMarker,
  NoteRecord,
  NoteRef,
  NoteVersion,
  WorkspaceId,
  WorkspaceItem,
} from "./workspace";

import type { ActivityArchive } from "./activity";
import type { TimingArchive } from "./timing";

export interface PortableWorkspace {
  workspaces: { personal: boolean; workspace: LocalWorkspace }[];
  notes: NoteRecord[];
  updates: DocumentUpdate[];
  items: { workspaceId: WorkspaceId; item: WorkspaceItem }[];
  blobs: {
    workspaceId: WorkspaceId;
    id: BlobId;
    bytes: Uint8Array;
    mediaType: string;
  }[];
  versions: (NoteVersion & NoteRef)[];
  lifecycle: NoteLifecycleMarker[];
  timing?: TimingArchive;
  activity?: ActivityArchive;
}

export const portableRowLimit = 50_000;
export const portableArchiveLimit = 64 * 1024 * 1024;
export const portableEntryLimit = 16 * 1024 * 1024;
