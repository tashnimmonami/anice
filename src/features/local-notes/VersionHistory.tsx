import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { NoteVersion } from "../../domain/workspace";
import { Button } from "../../ui/Primitives";
import { storageMessage, type NoteSession } from "./localNotes";
import {
  changedLines,
  describeVersion,
  previewVersion,
} from "./versionDocuments";

const versionLabels: Record<NoteVersion["kind"], string> = {
  automatic: "Automatic version",
  manual: "Saved version",
  "before-restore": "Before restore",
  restored: "Restored version",
};

function versionError(error: unknown) {
  return error instanceof Error && !(error instanceof DOMException)
    ? error.message
    : storageMessage(error);
}

export function VersionHistory({
  session,
  readOnly,
  pending,
  historyError,
  readError,
}: {
  session: NoteSession;
  readOnly: boolean;
  pending: boolean;
  historyError: string;
  readError: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<readonly NoteVersion[]>();
  const [selected, setSelected] = useState<string>();
  const [working, setWorking] = useState(false);
  const [confirming, setConfirming] = useState<string>();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const chosen = versions?.find(({ id }) => id === selected) ?? versions?.[0];

  useEffect(() => {
    if (!open) return;
    let active = true;
    let generation = 0;
    function refresh() {
      const attempt = ++generation;
      void session.listVersions().then(
        (list) => {
          if (active && generation === attempt) setVersions(list);
        },
        (reason: unknown) => {
          if (active && generation === attempt) {
            setVersions([]);
            setError(versionError(reason));
          }
        },
      );
    }
    refresh();
    const unsubscribe = session.subscribeToVersionChanges(refresh);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [open, session]);

  const preview = useMemo(() => {
    if (!open || !chosen) return undefined;
    try {
      return previewVersion(chosen.document);
    } catch {
      return undefined;
    }
  }, [chosen, open]);

  const current =
    preview && !readError ? describeVersion(session.doc) : undefined;
  const comparison =
    current && preview
      ? { current, ...changedLines(preview.text, current.text) }
      : undefined;

  async function save() {
    setWorking(true);
    setError("");
    setMessage("");
    try {
      const saved = await session.saveVersion();
      setSelected(undefined);
      setMessage(
        saved
          ? "Version saved."
          : "The latest version already contains these changes.",
      );
    } catch (reason) {
      setError(versionError(reason));
    } finally {
      setWorking(false);
    }
  }

  async function restore(version: NoteVersion) {
    setWorking(true);
    setError("");
    setMessage("");
    try {
      await session.restoreVersion(version.id);
      setSelected(undefined);
      setMessage("Version restored as a new current version.");
    } catch (reason) {
      setError(versionError(reason));
    } finally {
      setConfirming(undefined);
      setWorking(false);
    }
  }

  return (
    <>
      <Button
        className="secondary"
        aria-haspopup="dialog"
        onClick={() => {
          setVersions(undefined);
          setSelected(undefined);
          setMessage("");
          setError("");
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        Version history
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={headingId}
        className="version-history"
        onClose={() => {
          setOpen(false);
          setVersions(undefined);
          setConfirming(undefined);
        }}
      >
        <div className="dialog-heading">
          <h2 id={headingId}>Version history</h2>
          <Button className="secondary" onClick={() => dialog.current?.close()}>
            Close
          </Button>
        </div>
        <p>Versions are saved checkpoints of the title and body.</p>
        {historyError && <p role="status">{historyError}</p>}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        {!readOnly && (
          <Button
            className="secondary"
            disabled={working || pending || Boolean(readError)}
            onClick={() => void save()}
          >
            Save current version
          </Button>
        )}
        {!versions && <p role="status">Loading versions…</p>}
        {versions?.length === 0 && !error && <p>No versions saved yet.</p>}
        {versions && chosen && (
          <>
            <label className="history-field">
              Saved versions
              <select
                className="input"
                value={chosen.id}
                disabled={working}
                onChange={(event) => {
                  setSelected(event.target.value);
                  setConfirming(undefined);
                  setError("");
                  setMessage("");
                }}
              >
                {versions.map((version) => (
                  <option key={version.id} value={version.id}>
                    {versionLabels[version.kind]} ·{" "}
                    {new Date(version.createdAt).toLocaleString()}
                  </option>
                ))}
              </select>
            </label>
            {preview ? (
              <>
                <section aria-label="Version preview">
                  <h3>Version preview</h3>
                  <p>
                    <strong>{preview.title}</strong>
                  </p>
                  <pre>{preview.text || "Empty note body"}</pre>
                </section>
                {comparison && (
                  <section aria-label="Changes since this version">
                    <h3>Changes since this version</h3>
                    {preview.title !== comparison.current.title && (
                      <p>
                        Title changed from <del>{preview.title}</del> to{" "}
                        <ins>{comparison.current.title}</ins>.
                      </p>
                    )}
                    {comparison.removed.length > 0 && (
                      <div>
                        <strong>Previous text</strong>
                        <pre>
                          <del>
                            {comparison.removed.join("\n") || "(blank line)"}
                          </del>
                        </pre>
                      </div>
                    )}
                    {comparison.added.length > 0 && (
                      <div>
                        <strong>Current text</strong>
                        <pre>
                          <ins>
                            {comparison.added.join("\n") || "(blank line)"}
                          </ins>
                        </pre>
                      </div>
                    )}
                    {!comparison.removed.length &&
                      !comparison.added.length &&
                      preview.title === comparison.current.title && (
                        <p>
                          {preview.structure === comparison.current.structure
                            ? "The title and body match the current note."
                            : "Text matches. Formatting, blocks, or link details have changed."}
                        </p>
                      )}
                  </section>
                )}
                {!readOnly &&
                  preview.compatible &&
                  confirming !== chosen.id && (
                    <Button
                      className="secondary"
                      disabled={working || pending || Boolean(readError)}
                      onClick={() => setConfirming(chosen.id)}
                    >
                      Restore this version
                    </Button>
                  )}
                {confirming === chosen.id && !readOnly && (
                  <div>
                    <p>
                      Restore this title and body as a new current version? The
                      latest saved content will remain in history.
                    </p>
                    <div className="actions">
                      <Button
                        className="primary"
                        disabled={working || pending || Boolean(readError)}
                        onClick={() => void restore(chosen)}
                      >
                        Confirm restore version
                      </Button>
                      <Button
                        className="secondary"
                        disabled={working}
                        onClick={() => setConfirming(undefined)}
                      >
                        Cancel restore
                      </Button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p role="alert">This version could not be previewed.</p>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
