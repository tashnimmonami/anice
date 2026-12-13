import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
} from "@tiptap/react";
import Collaboration from "@tiptap/extension-collaboration";
import { useNavigate } from "react-router";
import { Maximize2, Minimize2 } from "lucide-react";
import type { NoteRecord } from "../../domain/workspace";
import { Button, Dialog, Input } from "../../ui/Primitives";
import { getLocalNotes, storageMessage, type NoteSession } from "./localNotes";
import {
  noteBody,
  compatibilityText,
  noteExtensions,
  prepareNotePaste,
} from "./noteSchema";
import { preserveEditorPosition } from "./editorPosition";
import { NoteToolbar } from "./NoteToolbar";
import { NoteFind, NoteFindHighlight } from "./NoteFind";
import { VersionHistory } from "./VersionHistory";
import { NoteExport } from "./NotePortabilityControls";
import { BlockControls, moveSelectedBlock, SlashMenu } from "./BlockControls";
import { NoteReference, NoteReferenceTargets } from "./NoteReference";
import {
  linkedNoteId,
  noteHref,
  noteWorkspace,
  type NoteLinkTarget,
} from "./organization";
import { noteTabKey, readTabState } from "./tabState";

type Picker = (options: { suggestedName: string }) => Promise<{
  createWritable(): Promise<{
    write(file: Blob): Promise<void>;
    close(): Promise<void>;
    abort(): Promise<void>;
  }>;
}>;

function download(file: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  const url = link.href;
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function SelectionCard({
  editor,
  open,
}: {
  editor: Editor;
  open(text: string): void;
}) {
  const text = useEditorState({
    editor,
    selector: ({ editor }) => {
      const { from, to } = editor.state.selection;
      return from === to ? "" : editor.state.doc.textBetween(from, to, "\n");
    },
  });
  return (
    <Button
      disabled={!text}
      className="secondary"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => open(text)}
    >
      Make flashcard from selection
    </Button>
  );
}
function Counts({ editor }: { editor: Editor }) {
  const current = useEditorState({
    editor,
    selector: ({ editor }) => editor.state.doc,
    equalityFn: Object.is,
  });
  const doc = useDeferredValue(current);
  const { words, characters } = useMemo(() => {
    const text = doc.textBetween(0, doc.content.size, "\n", "");
    const words = [
      ...text.matchAll(
        /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:[’'][\p{L}\p{N}\p{M}]+)*/gu,
      ),
    ].length;
    const characters = Array.from(text).length;
    return { words, characters };
  }, [doc]);
  return (
    <p className="note-counts" aria-label="Document counts">
      {words.toLocaleString()} {words === 1 ? "word" : "words"}
      <span aria-hidden="true"> · </span>
      {characters.toLocaleString()}{" "}
      {characters === 1 ? "character" : "characters"}
    </p>
  );
}

function editorAttributes(readOnly: boolean) {
  return {
    role: "textbox",
    "aria-label": "Note body",
    "aria-multiline": "true",
    "aria-readonly": String(readOnly),
  };
}

function EditorBody({
  session,
  readOnly,
  split,
  linkTargets,
  workspace,
}: {
  session: NoteSession;
  readOnly: boolean;
  workspace: ReturnType<typeof noteWorkspace>;
  split: boolean;
  linkTargets: readonly NoteLinkTarget[];
}) {
  const linkTrigger = useRef<HTMLButtonElement>(null);
  const findTrigger = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const resolver = useRef({ linkTargets, workspace });
  useLayoutEffect(() => {
    resolver.current = { linkTargets, workspace };
  }, [linkTargets, workspace]);
  const editor = useEditor(
    {
      immediatelyRender: false,
      enableContentCheck: true,
      editable: !readOnly,
      onContentError({ editor }) {
        editor.setEditable(false, false);
        session.markIncompatible();
      },
      extensions: [
        ...noteExtensions.map((extension) =>
          extension.name === NoteReference.name
            ? NoteReference.configure({
                resolve(title) {
                  const { linkTargets, workspace } = resolver.current;
                  const exact = title.normalize("NFKC").toLowerCase();
                  const matches = linkTargets.filter(
                    (item) =>
                      item.workspace === workspace &&
                      item.title.normalize("NFKC").toLowerCase() === exact,
                  );
                  return matches.length === 1 ? matches[0]?.id : undefined;
                },
              })
            : extension,
        ),
        Collaboration.configure({ document: session.doc, field: noteBody }),
        NoteFindHighlight,
      ],
      editorProps: {
        transformPastedHTML: prepareNotePaste,
        attributes: editorAttributes(readOnly),
        handleClick(_view, _position, event) {
          if (
            !(event.ctrlKey || event.metaKey) ||
            !(event.target instanceof Element)
          )
            return false;
          const href = event.target.closest("a[href]")?.getAttribute("href");
          const noteId = href ? linkedNoteId(href) : undefined;
          if (!noteId) return false;
          event.preventDefault();
          void navigate(noteHref(noteId));
          return true;
        },
        handleKeyDown(view, event) {
          if (event.isComposing) return false;
          if (
            (event.metaKey || event.ctrlKey) &&
            !event.altKey &&
            !event.shiftKey &&
            event.key.toLowerCase() === "f" &&
            findTrigger.current
          ) {
            event.preventDefault();
            findTrigger.current.click();
            return true;
          }
          if (
            (event.key === "Enter" || event.key === " ") &&
            event.target instanceof HTMLButtonElement &&
            event.target.parentElement?.dataset.type === "details"
          ) {
            event.preventDefault();
            event.target.click();
            return true;
          }
          if (
            event.altKey &&
            event.shiftKey &&
            !event.metaKey &&
            !event.ctrlKey &&
            (event.key === "ArrowUp" || event.key === "ArrowDown")
          ) {
            if (view.editable) {
              event.preventDefault();
              moveSelectedBlock(view, event.key === "ArrowUp" ? -1 : 1);
              return true;
            }
          }
          if (
            (event.metaKey || event.ctrlKey) &&
            event.altKey &&
            !event.shiftKey &&
            event.key.toLowerCase() === "k"
          ) {
            event.preventDefault();
            linkTrigger.current?.click();
            return true;
          }
          return false;
        },
      },
    },
    [session],
  );
  useLayoutEffect(() => {
    if (!editor) return;
    editor.setOptions({
      editorProps: {
        ...editor.options.editorProps,
        attributes: editorAttributes(readOnly),
      },
    });
    editor.setEditable(!readOnly, false);
  }, [editor, readOnly]);
  useLayoutEffect(
    () =>
      editor ? preserveEditorPosition(editor, session.ref, split) : undefined,
    [editor, session, split],
  );

  return (
    <>
      {editor && !readOnly && (
        <>
          <NoteToolbar
            editor={editor}
            linkTrigger={linkTrigger}
            linkTargets={linkTargets}
          />
          <SelectionCard
            editor={editor}
            open={(text) =>
              void navigate("/learning?workspace=" + workspace, {
                state: { text, note: session.ref.noteId },
              })
            }
          />
          <BlockControls editor={editor} />
          <SlashMenu editor={editor} />
        </>
      )}
      {editor && (
        <NoteFind editor={editor} readOnly={readOnly} trigger={findTrigger} />
      )}
      <NoteReferenceTargets.Provider value={linkTargets}>
        <EditorContent editor={editor} className="local-note-body" />
      </NoteReferenceTargets.Provider>
      {editor && <Counts editor={editor} />}
    </>
  );
}

export function NoteEditor({
  session,
  note,
  noteSize,
  focusTitle,
  split = false,
  linkTargets,
  organization,
}: {
  session: NoteSession;
  note: NoteRecord;
  noteSize: number;
  focusTitle: boolean;
  split?: boolean;
  linkTargets: readonly NoteLinkTarget[];
  organization: ReactNode;
}) {
  const view = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [backupMessage, setBackupMessage] = useState("");
  const [exporting, setExporting] = useState(false);
  const [focused, setFocused] = useState(false);
  const [trashError, setTrashError] = useState("");
  const [changingTrash, setChangingTrash] = useState(false);
  const title = useRef<HTMLInputElement>(null);
  const trashed = note.trashedAt !== undefined;

  useEffect(() => {
    if (!focused) return;
    const dismiss = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !event.isComposing &&
        !document.querySelector("dialog[open]")
      )
        setFocused(false);
    };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [focused]);

  useLayoutEffect(() => {
    if (
      focusTitle &&
      view.compatible &&
      !trashed &&
      !readTabState(noteTabKey(session.ref, "position"))
    ) {
      title.current?.focus();
    }
  }, [focusTitle, view.compatible, trashed, session]);

  async function changeTrash(shouldTrash: boolean) {
    setChangingTrash(true);
    setTrashError("");
    try {
      await getLocalNotes().storage.setNoteTrashed(
        note,
        shouldTrash ? Date.now() : undefined,
      );
      if (shouldTrash) setFocused(false);
    } catch (error) {
      setTrashError(storageMessage(error));
    } finally {
      setChangingTrash(false);
    }
  }

  async function permanentlyDelete() {
    setChangingTrash(true);
    setTrashError("");
    try {
      await getLocalNotes().storage.permanentlyDeleteNote(note);
    } catch (error) {
      setTrashError(storageMessage(error));
    } finally {
      setChangingTrash(false);
    }
  }

  async function exportNote() {
    setExporting(true);
    setBackupMessage("");
    const backup = session.backup();
    const picker = (window as Window & { showSaveFilePicker?: Picker })
      .showSaveFilePicker;
    try {
      if (picker) {
        const handle = await picker.call(window, {
          suggestedName: backup.name,
        });
        const file = await handle.createWritable();
        try {
          await file.write(backup.file);
          await file.close();
          if (!(await backup.confirm())) {
            setBackupMessage(
              "Note file saved. The backup status could not be recorded locally.",
            );
          }
        } catch (error) {
          await file.abort().catch(() => undefined);
          throw error;
        }
      } else {
        download(backup.file, backup.name);
        setBackupMessage("Download requested. Check that the file was saved.");
      }
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== "AbortError") {
        setBackupMessage("The browser could not save the note file.");
      }
    } finally {
      setExporting(false);
    }
  }

  const status = view.error
    ? "Save failed"
    : view.pending
      ? "Saving…"
      : view.readError
        ? "Local save status unavailable"
        : "Saved on device";
  return (
    <section
      className="local-note card"
      aria-label="Note editor"
      data-focus-mode={focused}
      style={{ "--note-size": noteSize + "px" } as CSSProperties}
    >
      <div className="note-editor-heading">
        <label className="note-title-field">
          Note title
          <Input
            ref={title}
            value={view.title}
            readOnly={trashed || !view.compatible}
            onChange={(event) => session.setTitle(event.target.value)}
          />
        </label>
        {!split && (
          <Button
            className="icon-button"
            aria-label={focused ? "Exit focus mode" : "Focus mode"}
            title={focused ? "Exit focus mode" : "Focus mode"}
            aria-pressed={focused}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => setFocused(!focused)}
          >
            {focused ? (
              <Minimize2 size={18} aria-hidden="true" />
            ) : (
              <Maximize2 size={18} aria-hidden="true" />
            )}
          </Button>
        )}
      </div>
      {trashed && (
        <div>
          <p role="status">This note is in Trash.</p>
          <p>Deleted {new Date(note.trashedAt!).toLocaleString()}</p>
        </div>
      )}
      {view.compatible ? (
        <EditorBody
          session={session}
          readOnly={trashed}
          split={split}
          linkTargets={linkTargets}
          workspace={noteWorkspace(note)}
        />
      ) : (
        <div className="note-compatibility">
          <p role="alert">
            <strong>Read-only compatibility mode.</strong> A newer editor is
            needed to edit this note. The original content is preserved.
          </p>
          <pre aria-label="Available note text">
            {compatibilityText(session.doc)}
          </pre>
        </div>
      )}
      <div className="note-save-details">
        <p role="status">
          {!view.compatible && view.pending && !view.error
            ? "Unsaved changes held for recovery"
            : status}
        </p>
        {view.recovered && <p>Recovered edits from this tab.</p>}
        {view.error && <p role="alert">{view.error}</p>}
        {view.pending && !view.checkpointed && (
          <p>
            Draft recovery storage is unavailable. Keep this tab open or save a
            note file.
          </p>
        )}
        {view.readError && <p role="alert">{view.readError}</p>}
        {trashError && <p role="alert">{trashError}</p>}
        <p>
          {view.backedUpRevision === view.revision
            ? "Current revision backed up as a note file"
            : "Backup unverified for this revision"}
        </p>
        <p>Synchronization off</p>
        <div className="actions">
          <NoteExport note={note} pending={view.pending} />
          <VersionHistory
            session={session}
            readOnly={trashed || !view.compatible}
            pending={view.pending}
            historyError={view.historyError}
            readError={view.readError}
          />
          {view.error && view.compatible && (
            <Button className="primary" onClick={() => void session.flush()}>
              Retry save
            </Button>
          )}
          <Button
            className="secondary"
            disabled={exporting}
            onClick={() => void exportNote()}
          >
            Save note file
          </Button>
          {trashed ? (
            <>
              <Button
                className="secondary"
                disabled={changingTrash}
                onClick={() => void changeTrash(false)}
              >
                Restore note
              </Button>
              <Dialog
                title="Permanently delete note?"
                trigger="Delete permanently"
                triggerLabel="Delete permanently"
                triggerClassName="secondary"
              >
                {(close) => (
                  <>
                    <p>
                      This removes the note and its versions from this device.
                      Its workspace attachment policy controls unused files.
                    </p>
                    <div className="actions">
                      <Button
                        className="danger"
                        disabled={changingTrash}
                        onClick={() => {
                          close();
                          void permanentlyDelete();
                        }}
                      >
                        Permanently delete note
                      </Button>
                      <Button className="secondary" onClick={close}>
                        Cancel
                      </Button>
                    </div>
                  </>
                )}
              </Dialog>
            </>
          ) : (
            <Dialog
              title="Delete note?"
              trigger="Delete note"
              triggerClassName="secondary"
            >
              {(close) => (
                <>
                  <p>Move this note to Trash? You can restore it later.</p>
                  <div className="actions">
                    <Button
                      className="danger"
                      disabled={changingTrash || view.pending}
                      onClick={() => {
                        close();
                        void changeTrash(true);
                      }}
                    >
                      Move to Trash
                    </Button>
                    <Button className="secondary" onClick={close}>
                      Cancel
                    </Button>
                  </div>
                </>
              )}
            </Dialog>
          )}
        </div>
        {backupMessage && <p role="status">{backupMessage}</p>}
      </div>
      {organization}
      <details className="note-shortcuts">
        <summary>Keyboard shortcuts</summary>
        <p>
          Ctrl or ⌘ + B, I, U for bold, italic, underline. Ctrl or ⌘ + Alt + K
          for a link. Ctrl or ⌘ + F finds text in the note body. Ctrl or ⌘ + Z
          to undo. Add Shift to redo. Ctrl or ⌘ + Alt + N for a new note.
        </p>
      </details>
    </section>
  );
}
