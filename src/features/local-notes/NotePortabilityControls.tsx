import { useState } from "react";
import type { NoteRecord, WorkspaceId } from "../../domain/workspace";
import { Button, Dialog, Input } from "../../ui/Primitives";
import { getLocalNotes } from "./localNotes";
import {
  downloadPortable,
  prepareNoteExport,
  printPortableNote,
  stageTextNote,
  type StagedNote,
} from "./notePortability";

export function portabilityError(error: unknown) {
  return error instanceof Error
    ? error.message
    : "The local operation could not be completed.";
}

export function NoteExport({
  note,
  pending,
}: {
  note: NoteRecord;
  pending: boolean;
}) {
  const [exported, setExported] =
    useState<ReturnType<typeof prepareNoteExport>>();
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  async function prepare() {
    setWorking(true);
    setError("");
    setExported(undefined);
    try {
      const { updates, snapshot } = await getLocalNotes().storage.load(note);
      setExported(prepareNoteExport(updates, snapshot));
    } catch (reason) {
      setError(portabilityError(reason));
    } finally {
      setWorking(false);
    }
  }
  return (
    <Dialog
      title="Export note"
      trigger="Export note"
      triggerClassName="secondary"
    >
      {() => (
        <div className="organization-form">
          <p>
            Prepare a copy of the saved note. The workspace backup includes file
            attachments and version history.
          </p>
          {error && <p role="alert">{error}</p>}
          {pending && (
            <p>
              Wait for this note to finish saving before preparing an export.
            </p>
          )}
          <Button
            className="secondary"
            disabled={pending || working}
            onClick={() => void prepare()}
          >
            {working ? "Preparing…" : "Prepare saved note"}
          </Button>
          {exported && (
            <>
              {exported.warnings.length > 0 && (
                <section aria-label="Markdown limitations">
                  <h3>Markdown limitations</h3>
                  <ul>
                    {exported.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </section>
              )}
              <div className="actions">
                <Button
                  className="secondary"
                  onClick={() =>
                    downloadPortable(
                      new Blob([exported.markdown], {
                        type: "text/markdown;charset=UTF-8",
                      }),
                      exported.base + ".md",
                    )
                  }
                >
                  Download Markdown
                </Button>
                <Button
                  className="secondary"
                  onClick={() =>
                    downloadPortable(
                      new Blob([exported.html], {
                        type: "text/html;charset=UTF-8",
                      }),
                      exported.base + ".html",
                    )
                  }
                >
                  Download HTML
                </Button>
                <Button
                  className="secondary"
                  onClick={() => printPortableNote(exported.printable)}
                >
                  Print or save as PDF
                </Button>
              </div>
              <p>
                Use your browser’s print destination to choose a printer or save
                a PDF.
              </p>
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}

export function NoteImport({
  workspace,
  onImport,
}: {
  workspace: WorkspaceId;
  onImport(note: NoteRecord): void;
}) {
  const [staged, setStaged] = useState<StagedNote>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  async function stage(file: File | undefined) {
    setStaged(undefined);
    setError("");
    if (!file) return;
    setWorking(true);
    try {
      setStaged(await stageTextNote(file));
    } catch (reason) {
      setError(portabilityError(reason));
    } finally {
      setWorking(false);
    }
  }
  return (
    <Dialog
      title="Import note"
      trigger="Import note"
      triggerClassName="secondary"
    >
      {(close) => (
        <div className="organization-form">
          <label>
            Markdown or HTML file
            <Input
              type="file"
              accept=".md,.markdown,.html,.htm"
              disabled={working}
              onChange={(event) => void stage(event.target.files?.[0])}
            />
          </label>
          <p>
            Review the preview before creating a new note. Existing notes keep
            their IDs and content, even when titles match.
          </p>
          {working && <p role="status">Working on this import…</p>}
          {error && <p role="alert">{error}</p>}
          {staged && (
            <section aria-label="Note import preview">
              <h3>{staged.title}</h3>
              <pre className="portable-preview">
                {staged.text || "This note has no text preview."}
              </pre>
              {staged.warnings.length > 0 && (
                <ul>
                  {staged.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              )}
              <Button
                className="primary"
                disabled={working}
                onClick={async () => {
                  setWorking(true);
                  setError("");
                  try {
                    const note = await getLocalNotes().create(workspace, {
                      template: staged.document,
                    });
                    setStaged(undefined);
                    close();
                    onImport(note);
                  } catch (reason) {
                    setError(portabilityError(reason));
                  } finally {
                    setWorking(false);
                  }
                }}
              >
                Create imported note
              </Button>
            </section>
          )}
        </div>
      )}
    </Dialog>
  );
}
