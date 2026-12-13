import { useId, useState } from "react";
import { dayAt, localZone } from "../../domain/tasks";
import {
  frequencies,
  habitEntries,
  habitEntryId,
  habitOccurrence,
  habitReminder,
  habitStreak,
  scheduleOn,
  type Habit,
  type HabitState,
} from "../../domain/planning";
import type { WorkspaceId, WorkspaceItem } from "../../domain/workspace";
import { Button, Input } from "../../ui/Primitives";
import { getLocalNotes } from "../local-notes/localNotes";
import { formValue, PlanningDialog } from "./PlanningDialog";

const labels = {
  daily: "Daily",
  weekly: "Weekly",
  custom: "Selected weekdays",
};
const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export function HabitEditor({
  habit,
  workspace,
  close,
}: {
  habit?: Habit;
  workspace: WorkspaceId;
  close(): void;
}) {
  const latest = habit?.schedules.at(-1);
  const [frequency, setFrequency] = useState(latest?.frequency ?? "daily");
  const [streak, setStreak] = useState(habit?.streak ?? "off");
  return (
    <PlanningDialog
      title={habit ? "Edit habit" : "New habit"}
      close={close}
      save={async (data) => {
        await getLocalNotes().storage.saveHabit(
          workspace,
          {
            name: formValue(data, "name"),
            zone: habit?.zone ?? formValue(data, "zone"),
            schedule: {
              frequency,
              weekdays:
                frequency === "custom"
                  ? data.getAll("weekday").map(Number)
                  : [],
              reminder: formValue(data, "reminder") || undefined,
            },
            streak,
            grace:
              streak === "show"
                ? Number(data.get("grace"))
                : (habit?.grace ?? 1),
            excuseSkips:
              streak === "show"
                ? data.has("excuse")
                : (habit?.excuseSkips ?? true),
          },
          habit,
        );
      }}
    >
      <label>
        Habit name{" "}
        <Input
          name="name"
          defaultValue={habit?.name}
          required
          maxLength={200}
        />
      </label>
      <div className="task-fields">
        <label>
          Schedule
          <select
            className="input"
            value={frequency}
            onChange={(event) =>
              setFrequency(event.target.value as typeof frequency)
            }
          >
            {frequencies.map((key) => (
              <option key={key} value={key}>
                {labels[key]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Time zone
          <Input
            name="zone"
            defaultValue={habit?.zone ?? localZone()}
            readOnly={!!habit}
            required
          />
        </label>
        <label>
          In-app reminder time
          <Input type="time" name="reminder" defaultValue={latest?.reminder} />
        </label>
      </div>
      {frequency === "custom" && (
        <fieldset className="task-link-options">
          <legend>Scheduled weekdays</legend>
          {weekdays.map((day, index) => (
            <label key={day}>
              <input
                type="checkbox"
                name="weekday"
                value={index + 1}
                defaultChecked={latest?.weekdays.includes(index + 1)}
              />{" "}
              {day}
            </label>
          ))}
        </fieldset>
      )}
      <p>
        Weekly habits have one occurrence per Monday to Sunday. Reminders appear
        here and on Overview when the app is open.
      </p>
      {habit && (
        <p>
          Schedule changes start after the current day or weekly period in this
          habit’s time zone.
        </p>
      )}
      <label>
        Streak display
        <select
          className="input"
          value={streak}
          onChange={(event) => setStreak(event.target.value as typeof streak)}
        >
          <option value="off">Off</option>
          <option value="show">Show completed occurrences</option>
        </select>
      </label>
      {streak === "show" && (
        <fieldset className="task-link-options">
          <legend>Streak settings</legend>
          <label>
            Consecutive missed occurrences allowed
            <Input
              type="number"
              name="grace"
              min={0}
              max={7}
              required
              defaultValue={habit?.grace ?? 1}
            />
          </label>
          <label>
            <input
              type="checkbox"
              name="excuse"
              defaultChecked={habit?.excuseSkips ?? true}
            />{" "}
            Allow skips without ending a streak
          </label>
        </fieldset>
      )}
    </PlanningDialog>
  );
}

export function HabitCard({
  habit,
  items,
  entries,
  workspace,
  now,
  edit,
}: {
  habit: Habit;
  items: readonly WorkspaceItem[];
  entries: ReturnType<typeof habitEntries>;
  workspace: WorkspaceId;
  now: number;
  edit(): void;
}) {
  const headingId = useId();
  const [selectedDay, setSelectedDay] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const today = dayAt(now, habit.zone).toString();
  const day = selectedDay || today;
  const occurrence = habitOccurrence(habit, day);
  const entry =
    occurrence && entries.get(habitEntryId(habit.id, occurrence.period));
  const active = scheduleOn(habit, today);
  const upcoming = habit.schedules.find(({ from }) => from > today);
  const due = habitReminder(habit, now, entries);
  const history = items
    .flatMap((item) =>
      item.kind === "habit-entry" && item.habitId === habit.id ? [item] : [],
    )
    .sort((a, b) => b.period.localeCompare(a.period));
  async function mark(state?: HabitState) {
    setPending(true);
    setError("");
    try {
      await getLocalNotes().storage.setHabitEntry(
        workspace,
        habit,
        day,
        state,
        entry?.revision ?? 0,
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The habit could not be updated.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="card planning-card" aria-labelledby={headingId}>
      <div className="planning-card-heading">
        <div>
          <h2 id={headingId}>{habit.name}</h2>
          <p>
            {active
              ? labels[active.frequency]
              : "Starts " + habit.schedules[0]!.from}{" "}
            · {habit.zone}
          </p>
        </div>
        <Button className="secondary" onClick={edit}>
          Edit habit
        </Button>
      </div>
      {upcoming && active && <p>Schedule changes on {upcoming.from}.</p>}
      {due && <p className="preference-notice">Reminder due</p>}
      {habit.streak === "show" && (
        <p>
          Current streak · {habitStreak(habit, today, entries)} completed
          occurrences in the past year
        </p>
      )}
      <div className="planning-occurrence">
        <label>
          Occurrence date
          <Input
            type="date"
            min={habit.schedules[0]!.from}
            max={today}
            value={day}
            disabled={pending}
            onChange={(event) => {
              setSelectedDay(event.target.value);
              setError("");
            }}
          />
        </label>
        <Button
          className="secondary"
          disabled={!selectedDay || pending}
          onClick={() => setSelectedDay("")}
        >
          Today
        </Button>
      </div>
      <p role="status">
        {!occurrence
          ? "No occurrence scheduled for this date."
          : (occurrence.period === occurrence.end
              ? occurrence.period
              : occurrence.period + " to " + occurrence.end) +
            " · " +
            (entry?.state === "completed"
              ? "Completed"
              : entry?.state === "skipped"
                ? "Skipped"
                : "Open")}
      </p>
      {occurrence && day <= today && (
        <div className="actions">
          <Button
            className="primary"
            disabled={pending || entry?.state === "completed"}
            onClick={() => void mark("completed")}
          >
            Complete habit
          </Button>
          <Button
            className="secondary"
            disabled={pending || entry?.state === "skipped"}
            onClick={() => void mark("skipped")}
          >
            Skip occurrence
          </Button>
          {entry && (
            <Button
              className="secondary"
              disabled={pending}
              onClick={() => void mark()}
            >
              Clear entry
            </Button>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <details>
        <summary>Habit history</summary>
        {history.length ? (
          <ul className="planning-links">
            {history.map((item) => (
              <li key={item.id}>
                <Button
                  className="secondary"
                  disabled={pending}
                  onClick={() => setSelectedDay(item.day)}
                >
                  {item.day}
                </Button>{" "}
                {item.state === "completed" ? "Completed" : "Skipped"}
              </li>
            ))}
          </ul>
        ) : (
          <p>No entries yet.</p>
        )}
      </details>
    </section>
  );
}
