import { useEffect, useState } from "react";
import {
  defaultRecoveryPolicy,
  type LocalWorkspace,
} from "../../domain/workspace";
import { Button, Dialog, Input } from "../../ui/Primitives";
import { getLocalNotes, storageMessage } from "./localNotes";

export function RecoverySettings({ workspace }: { workspace: LocalWorkspace }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const stored = workspace.retention ?? defaultRecoveryPolicy;

  useEffect(() => {
    const storage = getLocalNotes().storage;
    let active = true;
    function apply() {
      void storage
        .applyRecoveryPolicy(workspace.id, true)
        .catch((reason: unknown) => {
          if (
            active &&
            !(reason instanceof DOMException && reason.name === "NotFoundError")
          )
            setError("Retention could not run. " + storageMessage(reason));
        });
    }
    apply();
    const timer = window.setInterval(
      () => {
        if (document.visibilityState === "visible") apply();
      },
      60 * 60 * 1000,
    );
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [workspace.id]);

  async function save(form: FormData) {
    const days = (key: string) => {
      const value = form.get(key);
      return value === "" ? null : Number(value);
    };
    const storage = getLocalNotes().storage;
    setPending(true);
    setError("");
    setMessage("");
    let saved = false;
    try {
      await storage.setRecoveryPolicy(workspace.id, {
        historyDays: days("historyDays"),
        trashDays: days("trashDays"),
        attachmentCleanup:
          form.get("attachments") === "keep" ? "keep" : "remove-unreferenced",
      });
      saved = true;
      const { notes, versions } = await storage.applyRecoveryPolicy(
        workspace.id,
      );
      setMessage(
        "Policy saved. Removed " +
          notes +
          " notes and " +
          versions +
          " versions.",
      );
    } catch (reason) {
      setError(
        (saved ? "Policy saved. Retention could not run. " : "") +
          storageMessage(reason),
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Dialog
        title="Recovery settings"
        trigger="Recovery settings"
        triggerClassName="secondary"
      >
        {() => (
          <form
            className="organization-form"
            onSubmit={(event) => {
              event.preventDefault();
              void save(new FormData(event.currentTarget));
            }}
          >
            <p>
              These settings apply to {workspace.name || "Personal workspace"}.
              Leave a days field blank to keep items indefinitely.
            </p>
            <label>
              Keep versions for (days)
              <Input
                key={stored.historyDays ?? "forever"}
                name="historyDays"
                type="number"
                min={1}
                max={3650}
                defaultValue={stored.historyDays ?? ""}
              />
            </label>
            <label>
              Keep notes in Trash for (days)
              <Input
                key={stored.trashDays ?? "forever"}
                name="trashDays"
                type="number"
                min={1}
                max={3650}
                defaultValue={stored.trashDays ?? ""}
              />
            </label>
            <label>
              Attachment cleanup on permanent deletion
              <select
                key={stored.attachmentCleanup}
                className="input"
                name="attachments"
                defaultValue={stored.attachmentCleanup}
              >
                <option value="remove-unreferenced">
                  Remove files with no remaining references
                </option>
                <option value="keep">
                  Keep detached files in local storage
                </option>
              </select>
            </label>
            <p>
              Saving applies the policy now and permanently removes expired
              items. Files shared by remaining notes are preserved.
            </p>
            <Button className="primary" type="submit" disabled={pending}>
              Save and apply policy
            </Button>
            {message && <p role="status">{message}</p>}
            {error && <p role="alert">{error}</p>}
          </form>
        )}
      </Dialog>
      {error && <p role="status">{error}</p>}
    </>
  );
}
