import { Temporal } from "@js-temporal/polyfill";
import { useEffect, useRef, useState } from "react";
import {
  activityCategories,
  manualActivityCategories,
  type ActivityEvent,
  type ManualActivityCategory,
} from "../../domain/activity";
import { taskMoment } from "../../domain/tasks";
import { Button, Input } from "../../ui/Primitives";
import { getLocalNotes } from "../local-notes/localNotes";

function localInput(at: number, zone: string) {
  return Temporal.Instant.fromEpochMilliseconds(at)
    .toZonedDateTimeISO(zone)
    .toPlainDateTime()
    .toString({ smallestUnit: "minute", roundingMode: "trunc" });
}

export function ActivityEditor({
  event,
  zone,
  close,
}: {
  event?: ActivityEvent;
  zone: string;
  close(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [id] = useState(() => event?.id ?? "manual:" + crypto.randomUUID());
  const [category, setCategory] = useState<ManualActivityCategory>(
    event?.source === "manual"
      ? (event.category as ManualActivityCategory)
      : "study",
  );
  const [confirm, setConfirm] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const focus = event?.source === "focus";
  const duration = focus || category === "study";
  const originalZone = event?.zone ?? zone;
  const [initialTime] = useState(() =>
    localInput(event?.at ?? Date.now(), originalZone),
  );
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  async function run(action: () => Promise<unknown>) {
    setWorking(true);
    setError("");
    try {
      await action();
      dialog.current?.close();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The activity could not be saved.",
      );
      setWorking(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      onClose={close}
      aria-labelledby="activity-editor-heading"
    >
      <div className="dialog-heading">
        <h2 id="activity-editor-heading">
          {focus
            ? "Correct focus activity"
            : event
              ? "Edit activity"
              : "Log activity"}
        </h2>
        <Button
          className="secondary"
          disabled={working}
          onClick={() => dialog.current?.close()}
        >
          Close
        </Button>
      </div>
      <form
        className="organization-form"
        onSubmit={(submit) => {
          submit.preventDefault();
          const data = new FormData(submit.currentTarget);
          void run(() => {
            const local = String(data.get("time"));
            const at =
              event && local === initialTime
                ? event.at
                : taskMoment(local, originalZone).at;
            const amount = Number(data.get("quantity"));
            const quantity = duration ? Math.round(amount * 60_000) : amount;
            const storage = getLocalNotes().storage;
            if (focus)
              return storage.correctFocusActivity(event, {
                at,
                quantity,
                excluded: data.has("excluded"),
              });
            return storage.saveManualActivity(
              id,
              {
                category,
                at,
                quantity,
                label: String(data.get("label") ?? ""),
              },
              event?.revision,
            );
          });
        }}
      >
        {focus ? (
          <p>
            Changes apply to activity reports. Timing keeps the original
            session.
          </p>
        ) : (
          <>
            <label>
              Activity category
              <select
                className="input"
                value={category}
                disabled={working}
                onChange={(event) =>
                  setCategory(event.target.value as ManualActivityCategory)
                }
              >
                {manualActivityCategories.map((value) => (
                  <option key={value} value={value}>
                    {activityCategories[value]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Label (optional)
              <Input
                name="label"
                maxLength={120}
                defaultValue={event?.label}
                readOnly={working}
              />
            </label>
          </>
        )}
        <label>
          Activity date and time
          <Input
            type="datetime-local"
            name="time"
            required
            defaultValue={initialTime}
            readOnly={working}
          />
        </label>
        <p>Time zone · {originalZone}</p>
        <label>
          {duration ? "Minutes" : "Count"}
          <Input
            key={duration ? "duration" : "count"}
            name="quantity"
            type="number"
            required
            min={duration ? 0.01 : 1}
            max={duration ? 1440 : 10000}
            step={duration ? "any" : 1}
            readOnly={working}
            defaultValue={
              event && (event.category === "study" || focus) === duration
                ? duration
                  ? event.quantity / 60_000
                  : event.quantity
                : duration
                  ? 25
                  : 1
            }
          />
        </label>
        {focus && (
          <label className="activity-checkbox">
            <input
              type="checkbox"
              name="excluded"
              defaultChecked={event.excluded}
              disabled={working}
            />{" "}
            Exclude this session from reports
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        {confirm && event ? (
          <>
            <p>Delete this activity entry?</p>
            <div className="actions">
              <Button
                className="danger"
                disabled={working}
                onClick={() =>
                  void run(() =>
                    getLocalNotes().storage.deleteManualActivity(event),
                  )
                }
              >
                Confirm delete activity
              </Button>
              <Button
                className="secondary"
                disabled={working}
                onClick={() => setConfirm(false)}
              >
                Keep entry
              </Button>
            </div>
          </>
        ) : (
          <div className="actions">
            <Button className="primary" type="submit" disabled={working}>
              {focus ? "Save correction" : "Save activity"}
            </Button>
            {event?.source === "manual" && (
              <Button
                className="secondary"
                disabled={working}
                onClick={() => setConfirm(true)}
              >
                Delete activity
              </Button>
            )}
          </div>
        )}
      </form>
    </dialog>
  );
}
