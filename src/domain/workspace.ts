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
