import { Link } from "react-router";
import { latestReviews, type Learning } from "../../domain/learning";
import { useState } from "react";
import { Temporal } from "@js-temporal/polyfill";
import { Button, Input } from "../../ui/Primitives";
import { dayAt, dueDay, plainDate, type TaskRecord } from "../../domain/tasks";

type Layout = "day" | "week" | "month";

export function TaskCalendar({
  tasks,
  learning,
  workspace,
  now,
  zone,
  edit,
}: {
  tasks: readonly TaskRecord[];
  learning: Learning;
  workspace: string;
  now: number;
  zone: string;
  edit(task: TaskRecord): void;
}) {
  const today = dayAt(now, zone);
  const [date, setDate] = useState(today);
  const [layout, setLayout] = useState<Layout>("month");
  const first = layout === "month" ? date.with({ day: 1 }) : date;
  const start =
    layout === "day" ? first : first.subtract({ days: first.dayOfWeek - 1 });
  const duration =
    layout === "day"
      ? 1
      : layout === "week"
        ? 7
        : Math.ceil((first.daysInMonth + first.dayOfWeek - 1) / 7) * 7;
  const days = Array.from({ length: duration }, (_, index) =>
    start.add({ days: index }),
  );
  type Entry = {
    task: TaskRecord;
    label: string;
    kind: "due" | "deadline";
    sort: number;
  };
  const entries = new Map<string, Entry[]>();
  function add(date: string, entry: Entry) {
    const matches = entries.get(date) ?? [];
    matches.push(entry);
    entries.set(date, matches);
  }
  const times = new Intl.DateTimeFormat(undefined, {
    timeStyle: "short",
    timeZone: zone,
  });
  for (const task of tasks) {
    if (task.due)
      add(dueDay(task.due, zone), {
        task,
        label: task.due.kind === "time" ? times.format(task.due.at) : "Due",
        kind: "due",
        sort: task.due.kind === "time" ? task.due.at : -1,
      });
    if (task.deadline)
      add(task.deadline, {
        task,
        label: "Deadline",
        kind: "deadline",
        sort: -1,
      });
  }
  const counts = new Map<string, number>();
  for (const r of latestReviews(learning).values()) {
    const day = dayAt(r.due, zone).toString();
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  function move(step: number) {
    const change =
      layout === "month"
        ? { months: step }
        : layout === "week"
          ? { weeks: step }
          : { days: step };
    setDate(date.add(change));
  }
  const dateLabel = (value: Temporal.PlainDate) =>
    value.toLocaleString(undefined, { dateStyle: "medium" });
  const heading =
    layout === "month"
      ? date.toLocaleString(undefined, { month: "long", year: "numeric" })
      : layout === "week"
        ? dateLabel(start) + " – " + dateLabel(start.add({ days: 6 }))
        : dateLabel(date);
  return (
    <section className="card task-calendar" aria-label="Task calendar">
      <div className="actions">
        <label>
          Calendar layout
          <select
            className="input"
            value={layout}
            onChange={(event) => setLayout(event.target.value as Layout)}
          >
            <option value="day">Daily</option>
            <option value="week">Weekly</option>
            <option value="month">Monthly</option>
          </select>
        </label>
        <label>
          Calendar date
          <Input
            type="date"
            value={date.toString()}
            onChange={(event) => {
              if (event.target.value) setDate(plainDate(event.target.value));
            }}
          />
        </label>
        <Button className="secondary" onClick={() => move(-1)}>
          Previous period
        </Button>
        <Button className="secondary" onClick={() => setDate(today)}>
          Go to today
        </Button>
        <Button className="secondary" onClick={() => move(1)}>
          Next period
        </Button>
      </div>
      <h2>{heading}</h2>
      <div className="calendar-days" data-layout={layout}>
        {days.map((day) => {
          const iso = day.toString();
          const appointments = [...(entries.get(iso) ?? [])].sort(
            (a, b) =>
              a.sort - b.sort || a.task.title.localeCompare(b.task.title),
          );
          return (
            <section
              className="calendar-day"
              key={iso}
              aria-label={iso}
              data-outside={layout === "month" && day.month !== date.month}
              aria-current={day.equals(today) ? "date" : undefined}
            >
              <h3>
                <time dateTime={iso}>
                  {day.toLocaleString(undefined, {
                    weekday: "short",
                    day: "numeric",
                  })}
                </time>
              </h3>
              {counts.has(iso) && (
                <Link to={"/learning?workspace=" + workspace}>
                  {counts.get(iso)} scheduled flashcard{" "}
                  {counts.get(iso) === 1 ? "review" : "reviews"}
                </Link>
              )}
              {appointments.length > 0 ? (
                <ul>
                  {appointments.map(({ task, kind, label }) => (
                    <li key={task.id + ":" + kind}>
                      <Button
                        className="secondary calendar-entry"
                        onClick={() => edit(task)}
                      >
                        <span>{label}</span>
                        {task.title}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                layout === "day" && <p>No scheduled tasks.</p>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
