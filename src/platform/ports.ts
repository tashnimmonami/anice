import type {
  BlobId,
  DocumentUpdate,
  NoteRef,
  WorkspaceId,
} from "../domain/workspace";

// Contracts only. Each adapter must pass its phase's durability or permission checks.
export interface StoragePort {
  open(workspace: WorkspaceId, schemaVersion: number): Promise<void>;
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
  index(update: DocumentUpdate): Promise<void>;
  query(workspace: WorkspaceId, text: string): Promise<readonly NoteRef[]>;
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
