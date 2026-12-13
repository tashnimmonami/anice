import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import type { PortableWorkspace } from "../../domain/portableWorkspace";
import type {
  BackupDirectory,
  BackupPreferences,
} from "../../platform/backupPreferences";
import { Button, Dialog, Input } from "../../ui/Primitives";
import { getLocalNotes } from "./localNotes";
import { downloadPortable } from "./notePortability";
import { portabilityError } from "./NotePortabilityControls";
import { rememberWorkspace } from "./organization";
import {
  createWorkspaceArchive,
  digest,
  readWorkspaceArchive,
} from "./workspaceArchive";

type DirectoryPicker = (options: {
  mode: "readwrite";
}) => Promise<BackupDirectory>;
const day = 24 * 60 * 60 * 1000;
const initial: BackupPreferences = { intervalDays: null };

function due({ intervalDays, verifiedAt }: BackupPreferences) {
  return (
    intervalDays !== null &&
    (!verifiedAt || Date.now() - verifiedAt >= intervalDays * day)
  );
}

function reminderDue(preferences: BackupPreferences) {
  return due({
    ...preferences,
    verifiedAt: Math.max(
      preferences.verifiedAt ?? 0,
      preferences.reminderSnoozedAt ?? 0,
    ),
  });
}

function archiveName() {
  return (
    "anice-workspaces-" +
    new Date().toISOString().replace(/[:.]/g, "-") +
    "-" +
    crypto.randomUUID().slice(0, 8) +
    ".anice-backup.json"
  );
}

async function captureBackup() {
  const notes = getLocalNotes();
  if (notes.hasPendingEdits())
    throw new Error(
      "Wait for all edits in this tab to save before backing up.",
    );
  return createWorkspaceArchive(await notes.storage.readPortableWorkspace());
}

async function writeVerifiedBackup(directory: BackupDirectory) {
  if ((await directory.queryPermission({ mode: "readwrite" })) !== "granted")
    throw new Error("Choose the backup folder again to renew permission.");
  const blob = await captureBackup();
  const name = archiveName();
  const file = await directory.getFileHandle(name, { create: true });
  try {
    const writer = await file.createWritable();
    try {
      await writer.write(blob);
      await writer.close();
    } catch (error) {
      await writer.abort().catch(() => undefined);
      throw error;
    }
    const saved = await file.getFile();
    if (
      saved.size !== blob.size ||
      (await digest(new Uint8Array(await saved.arrayBuffer()))) !==
        (await digest(new Uint8Array(await blob.arrayBuffer())))
    )
      throw new Error("The written file did not pass verification.");
  } catch (error) {
    await directory.removeEntry(name).catch(() => undefined);
    throw error;
  }
  return getLocalNotes().storage.writeBackupPreferences({
    verifiedAt: Date.now(),
  });
}

export function WorkspaceBackup() {
  const navigate = useNavigate();
  const storage = getLocalNotes().storage;
  const active = useRef(false);
  const [preferences, setPreferences] = useState(initial);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [scheduleError, setScheduleError] = useState("");
  const [message, setMessage] = useState("");
  const [stage, setStage] = useState<PortableWorkspace>();
  const picker = (window as Window & { showDirectoryPicker?: DirectoryPicker })
    .showDirectoryPicker;

  useEffect(() => {
    let mounted = true;
    let checking = false;
    async function check() {
      if (checking || active.current || document.visibilityState !== "visible")
        return;
      checking = true;
      try {
        const current = (await storage.readBackupPreferences()) ?? initial;
        if (mounted) setPreferences(current);
        if (!mounted || !current.directory || !due(current) || !navigator.locks)
          return;
        if (getLocalNotes().hasPendingEdits()) return;
        await navigator.locks.request(
          "anice-workspace-backup",
          { ifAvailable: true },
          async (lock) => {
            if (
              !lock ||
              !mounted ||
              active.current ||
              document.visibilityState !== "visible"
            )
              return;
            const fresh = (await storage.readBackupPreferences()) ?? initial;
            if (!fresh.directory || !due(fresh)) return;
            const result = await writeVerifiedBackup(fresh.directory);
            if (mounted) {
              setPreferences(result);
              setScheduleError("");
            }
          },
        );
      } catch (reason) {
        if (mounted) setScheduleError(portabilityError(reason));
      } finally {
        checking = false;
      }
    }
    void check();
    const timer = window.setInterval(() => void check(), 60000);
    document.addEventListener("visibilitychange", check);
    return () => {
      mounted = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [storage]);

  async function run(task: () => Promise<void>) {
    if (active.current) return;
    active.current = true;
    setWorking(true);
    setMessage("");
    setError("");
    try {
      await task();
    } catch (reason) {
      if (!(reason instanceof DOMException && reason.name === "AbortError"))
        setError(portabilityError(reason));
    } finally {
      active.current = false;
      setWorking(false);
    }
  }

  async function downloadBackup() {
    downloadPortable(await captureBackup(), archiveName());
    setMessage(
      "Download requested. Check that the file was saved. This download has no verified receipt.",
    );
  }

  async function backUp() {
    const current = (await storage.readBackupPreferences()) ?? initial;
    if (current.directory) {
      const save = async () =>
        setPreferences(await writeVerifiedBackup(current.directory!));
      if (navigator.locks)
        await navigator.locks.request("anice-workspace-backup", save);
      else await save();
      setScheduleError("");
      setMessage("Backup saved to the selected folder and verified.");
    } else {
      await downloadBackup();
    }
  }

  return (
    <>
      {reminderDue(preferences) && <p role="status">Workspace backup due.</p>}
      {scheduleError && (
        <p role="status">Automatic backup paused. {scheduleError}</p>
      )}
      <Dialog
        title="Workspace backup"
        trigger="Workspace backup"
        triggerClassName="secondary"
      >
        {(close) => (
          <div className="organization-form">
            <p>
              Back up all local workspaces together to preserve relationships
              between them. The readable archive includes private workspace
              content, timing data and activity history.
            </p>
            <Button
              className="primary"
              disabled={working}
              onClick={() => void run(backUp)}
            >
              Back up all workspaces
            </Button>
            {preferences.directory && (
              <Button
                className="secondary"
                disabled={working}
                onClick={() => void run(downloadBackup)}
              >
                Download workspace archive
              </Button>
            )}
            <section aria-label="Backup reminders and destination">
              <h3>Backup reminders and destination</h3>
              <form
                className="organization-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const field = new FormData(event.currentTarget).get("days");
                  void run(async () => {
                    const days = field === "" ? null : Number(field);
                    if (
                      days !== null &&
                      (!Number.isInteger(days) || days < 1 || days > 365)
                    )
                      throw new Error(
                        "Enter a reminder interval from 1 to 365 days.",
                      );
                    setPreferences(
                      await storage.writeBackupPreferences({
                        intervalDays: days,
                      }),
                    );
                    setMessage(
                      days === null
                        ? "Backup schedule turned off."
                        : "Backup interval saved.",
                    );
                  });
                }}
              >
                <label>
                  Backup interval (days)
                  <Input
                    key={preferences.intervalDays ?? "off"}
                    type="number"
                    name="days"
                    min={1}
                    max={365}
                    defaultValue={preferences.intervalDays ?? ""}
                  />
                </label>
                <Button className="secondary" type="submit" disabled={working}>
                  Save interval
                </Button>
              </form>
              <p>
                Leave the interval blank to turn off reminders and automatic
                copies. Automatic copies require a permitted folder and Local
                notes open and visible.
              </p>
              {reminderDue(preferences) && (
                <Button
                  className="secondary"
                  disabled={working}
                  onClick={() =>
                    void run(async () => {
                      setPreferences(
                        await storage.writeBackupPreferences({
                          reminderSnoozedAt: Date.now(),
                        }),
                      );
                      setMessage("Reminder snoozed for one backup interval.");
                    })
                  }
                >
                  Snooze reminder
                </Button>
              )}
              {picker && (
                <Button
                  className="secondary"
                  disabled={working}
                  onClick={() =>
                    void run(async () => {
                      const directory = await picker.call(window, {
                        mode: "readwrite",
                      });
                      setPreferences(
                        await storage.writeBackupPreferences({ directory }),
                      );
                      setScheduleError("");
                      setMessage("Local backup folder selected.");
                    })
                  }
                >
                  Choose backup folder
                </Button>
              )}
              {preferences.directory && (
                <>
                  <p>Destination {preferences.directory.name}</p>
                  <Button
                    className="secondary"
                    disabled={working}
                    onClick={() =>
                      void run(async () => {
                        setPreferences(
                          await storage.writeBackupPreferences({
                            directory: undefined,
                          }),
                        );
                        setScheduleError("");
                      })
                    }
                  >
                    Forget backup folder
                  </Button>
                </>
              )}
              {(!picker || !navigator.locks) && (
                <p>
                  Automatic folder backups are unavailable in this browser.
                  Manual downloads are available.
                </p>
              )}
              <p>
                {preferences.verifiedAt
                  ? "Last verified write " +
                    new Date(preferences.verifiedAt).toLocaleString()
                  : "No verified folder backup recorded."}
              </p>
            </section>
            <section aria-label="Restore workspace backup">
              <h3>Restore workspace backup</h3>
              <p>
                Restore into a clean installation. Existing workspace data stays
                in place if a duplicate or invalid archive is found.
              </p>
              <label>
                Workspace archive
                <Input
                  type="file"
                  accept=".json"
                  disabled={working}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    setStage(undefined);
                    if (file)
                      void run(async () =>
                        setStage(await readWorkspaceArchive(file)),
                      );
                  }}
                />
              </label>
              {stage && (
                <>
                  <p role="status">
                    Archive verified with {stage.workspaces.length} workspaces,{" "}
                    {stage.notes.length} notes, {stage.blobs.length} files, and{" "}
                    {stage.versions.length} versions.
                  </p>
                  {stage.timing && (
                    <p>
                      {stage.timing.history.length} timer sessions and timing
                      settings.
                    </p>
                  )}
                  {stage.activity && (
                    <p>
                      {stage.activity.events.length} activity ledger entries and
                      the activity time zone.
                    </p>
                  )}
                  <Button
                    className="primary"
                    disabled={working}
                    onClick={() =>
                      void run(async () => {
                        if (getLocalNotes().hasPendingEdits())
                          throw new Error(
                            "Wait for pending edits before restoring.",
                          );
                        const workspace =
                          await storage.restorePortableWorkspace(stage);
                        setStage(undefined);
                        rememberWorkspace(workspace);
                        close();
                        void navigate(
                          "/notes?workspace=" + encodeURIComponent(workspace),
                          { replace: true },
                        );
                      })
                    }
                  >
                    Restore verified archive
                  </Button>
                </>
              )}
            </section>
            {working && <p role="status">Working on the backup…</p>}
            {message && <p role="status">{message}</p>}
            {error && <p role="alert">{error}</p>}
          </div>
        )}
      </Dialog>
    </>
  );
}
