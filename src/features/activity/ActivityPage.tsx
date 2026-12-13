import { useEffect, useMemo, useState } from "react";
import {
  activityCategories,
  activityDay,
  activityQuantity,
  formatActivityQuantity,
  type ActivityArchive,
  type ActivityEvent,
  type ActivityFilter,
} from "../../domain/activity";
import { localZone, plainDate } from "../../domain/tasks";
import { systemClock } from "../../platform/clock";
import { Button, Input } from "../../ui/Primitives";
import { getLocalNotes } from "../local-notes/localNotes";
import { ActivityCalendar } from "./ActivityCalendar";
import { ActivityEditor } from "./ActivityEditor";
import { ActivityReports, dateLabel } from "./ActivityReports";

function useActivity(year: number, attempt: number) {
  const [state, setState] = useState<{
    year: number;
    attempt: number;
    data?: ActivityArchive;
    error?: string;
  }>();
  useEffect(() => {
    const { storage } = getLocalNotes();
    let active = true;
    let sequence = 0;
    let refreshTimer: number | undefined;
    async function load() {
      const current = ++sequence;
      try {
        const data = await storage.readActivity(year);
        if (active && current === sequence) setState({ year, attempt, data });
      } catch {
        if (active && current === sequence)
          setState({
            year,
            attempt,
            error: "Local activity could not be loaded.",
          });
      }
    }
    const unsubscribe = storage.subscribe((change) => {
      if (change === "history") return;
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => void load(), 150);
    });
    void load();
    const refresh = () => {
      if (!document.hidden) void load();
    };
    const poll = window.setInterval(refresh, 10_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(poll);
      window.clearTimeout(refreshTimer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [year, attempt]);
  return state?.year === year && state.attempt === attempt ? state : undefined;
}

function eventName(event: ActivityEvent) {
  return (
    event.label ||
    {
      study: "Study time logged",
      focus: "Completed focus session",
      notes: "Note written or updated",
      tasks: "Task completed",
      flashcards: "Flashcards reviewed",
      habits: "Habit completed",
      milestones: "Milestone completed",
      custom: "Custom activity",
    }[event.category]
  );
}

function EventList({
  entries,
  edit,
  showDate = false,
}: {
  entries: readonly ActivityEvent[];
  edit(event: ActivityEvent): void;
  showDate?: boolean;
}) {
  return (
    <ul className="activity-events">
      {entries.map((event) => {
        const time = new Intl.DateTimeFormat(undefined, {
          timeZone: event.zone,
          timeStyle: "short",
        }).format(event.at);
        const amount =
          event.category === "focus"
            ? formatActivityQuantity(event.quantity, "study") + " of focus"
            : formatActivityQuantity(event.quantity, event.category);
        return (
          <li key={event.id}>
            <div>
              <strong>{eventName(event)}</strong>
              <small>
                {showDate && dateLabel(event.day) + " · "}
                <time dateTime={new Date(event.at).toISOString()}>
                  {time}
                </time>{" "}
                · {event.zone}
              </small>
            </div>
            <span>{event.excluded ? "Excluded" : amount}</span>
            {(event.source === "manual" || event.source === "focus") && (
              <Button className="secondary" onClick={() => edit(event)}>
                {event.source === "focus"
                  ? "Correct focus activity"
                  : "Edit activity"}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Timeline({
  entries,
  edit,
}: {
  entries: readonly ActivityEvent[];
  edit(event: ActivityEvent): void;
}) {
  const [limit, setLimit] = useState(20);
  return (
    <section className="card activity-report" aria-label="Activity timeline">
      <h2>Activity timeline</h2>
      {entries.length ? (
        <EventList entries={entries.slice(0, limit)} edit={edit} showDate />
      ) : (
        <p>No activity in this timeline yet.</p>
      )}
      {entries.length > limit && (
        <Button className="secondary" onClick={() => setLimit(limit + 20)}>
          Show earlier activity
        </Button>
      )}
    </section>
  );
}

function ActivityZone({ zone }: { zone: string }) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  return (
    <details className="activity-zone">
      <summary>Activity time zone · {zone}</summary>
      <form
        className="organization-form"
        onSubmit={(event) => {
          event.preventDefault();
          const value = String(new FormData(event.currentTarget).get("zone"));
          setError("");
          setStatus("");
          setWorking(true);
          void getLocalNotes()
            .storage.setActivityZone(value)
            .then(() => setStatus("Time zone saved for new entries."))
            .catch((reason: unknown) =>
              setError(
                reason instanceof Error
                  ? reason.message
                  : "The time zone could not be saved.",
              ),
            )
            .finally(() => setWorking(false));
        }}
      >
        <label>
          Time zone for new activity
          <Input
            name="zone"
            key={zone}
            defaultValue={zone}
            required
            maxLength={100}
            spellCheck={false}
          />
        </label>
        <p>
          Existing entries keep the calendar day and time zone they were
          recorded with.
        </p>
        <Button className="secondary" type="submit" disabled={working}>
          Save time zone
        </Button>
        {status && <p role="status">{status}</p>}
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  );
}

export function ActivityPage() {
  const [now, setNow] = useState(systemClock.wallTimeMs);
  const [year, setYear] = useState(() =>
    Number(activityDay(now, localZone()).slice(0, 4)),
  );
  const [attempt, retry] = useState(0);
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [selected, select] = useState<string>();
  const [editor, setEditor] = useState<{ event?: ActivityEvent }>();
  const state = useActivity(year, attempt);
  const data = state?.data;
  const today = activityDay(now, data?.zone ?? localZone());
  const latestYear = Math.max(year, Number(today.slice(0, 4)));
  const day =
    selected ?? (today.startsWith(year + "-") ? today : year + "-01-01");
  const entries = useMemo(
    () =>
      [...(data?.events ?? [])].sort(
        (a, b) =>
          b.day.localeCompare(a.day) || b.at - a.at || a.id.localeCompare(b.id),
      ),
    [data],
  );
  const totals = useMemo(() => {
    const result = new Map<string, number>();
    for (const event of entries) {
      const amount = activityQuantity(event, filter);
      if (amount) result.set(event.day, (result.get(event.day) ?? 0) + amount);
    }
    return result;
  }, [entries, filter]);
  const timeline = entries.filter(
    (event) => filter === "all" || event.category === filter,
  );
  const daily = timeline.filter(
    (event) => event.day === day && !event.excluded,
  );
  const listDays = [...totals]
    .filter(([date]) => date.startsWith(day.slice(0, 7)))
    .sort(([a], [b]) => a.localeCompare(b));
  useEffect(() => {
    const refresh = () => setNow(systemClock.wallTimeMs());
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return (
    <div className="activity-page">
      <header className="page-heading activity-section-heading">
        <div>
          <h1>Activity</h1>
          <p>Your activity stays on this device.</p>
        </div>
        {data && (
          <Button className="primary" onClick={() => setEditor({})}>
            Log activity
          </Button>
        )}
      </header>
      <section className="card activity-panel" aria-label="Annual activity">
        <div className="activity-section-heading">
          <h2>Activity calendar</h2>
          <div className="actions">
            <label>
              Activity filter
              <select
                className="input"
                value={filter}
                onChange={(event) =>
                  setFilter(event.target.value as ActivityFilter)
                }
              >
                <option value="all">All activity</option>
                {Object.entries(activityCategories).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Year
              <select
                className="input"
                value={year}
                onChange={(event) => {
                  setYear(Number(event.target.value));
                  select(undefined);
                }}
              >
                {Array.from(
                  {
                    length: latestYear - 1969,
                  },
                  (_, index) => latestYear - index,
                ).map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
        {!state && <p role="status">Loading local activity…</p>}
        {state?.error && (
          <div role="alert">
            <p>{state.error}</p>
            <Button className="secondary" onClick={() => retry(attempt + 1)}>
              Retry activity
            </Button>
          </div>
        )}
        {data && (
          <>
            <details className="activity-list-view">
              <summary>Calendar list view</summary>
              <label>
                Choose a day
                <Input
                  type="date"
                  min={year + "-01-01"}
                  max={year + "-12-31"}
                  value={day}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value.startsWith(year + "-")) select(value);
                  }}
                />
              </label>
              <a href="#activity-day-details">Go to selected day details</a>
              <h3>
                Active days in{" "}
                {plainDate(day).toLocaleString(undefined, { month: "long" })}
              </h3>
              {listDays.length ? (
                <ul>
                  {listDays.map(([date, amount]) => (
                    <li key={date}>
                      <Button
                        className="secondary"
                        aria-pressed={date === day}
                        onClick={() => select(date)}
                      >
                        {dateLabel(date)} ·{" "}
                        {formatActivityQuantity(amount, filter)}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>No activity for this filter this month.</p>
              )}
            </details>
            <ActivityCalendar
              year={year}
              today={today}
              selected={day}
              totals={totals}
              filter={filter}
              onSelect={select}
            />
            <div
              className="activity-legend"
              aria-label="Color intensity is relative to this year and filter"
            >
              <span>Less</span>
              {[0, 1, 2, 3, 4].map((level) => (
                <i
                  key={level}
                  data-level={level}
                  className="activity-day"
                  aria-hidden="true"
                />
              ))}
              <span>More</span>
            </div>
          </>
        )}
      </section>
      {data && (
        <>
          <section
            id="activity-day-details"
            tabIndex={-1}
            className="card activity-panel"
            aria-label="Daily activity"
          >
            <div className="activity-section-heading">
              <h2>{dateLabel(day)}</h2>
              <p role="status">
                {formatActivityQuantity(totals.get(day) ?? 0, filter)}
              </p>
            </div>
            {daily.length ? (
              <EventList
                entries={daily}
                edit={(event) => setEditor({ event })}
              />
            ) : (
              <p>No activity for this filter on this day.</p>
            )}
          </section>
          <ActivityReports
            entries={entries}
            totals={totals}
            today={today}
            year={year}
            filter={filter}
          />
          <Timeline
            key={year + ":" + filter}
            entries={timeline}
            edit={(event) => setEditor({ event })}
          />
          <ActivityZone zone={data.zone} />
        </>
      )}
      {data && editor && (
        <ActivityEditor
          event={editor.event}
          zone={data.zone}
          close={() => setEditor(undefined)}
        />
      )}
    </div>
  );
}
