import { useRef, type KeyboardEvent } from "react";
import { plainDate } from "../../domain/tasks";
import {
  formatActivityQuantity,
  type ActivityFilter,
} from "../../domain/activity";

const weekdays = ["M", "T", "W", "T", "F", "S", "S"];
const monthText = (day: string) =>
  plainDate(day).toLocaleString(undefined, { month: "long" });

export function ActivityCalendar({
  year,
  selected,
  totals,
  filter,
  today,
  onSelect,
}: {
  year: number;
  selected: string;
  totals: ReadonlyMap<string, number>;
  filter: ActivityFilter;
  today: string;
  onSelect(day: string): void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const max = Math.max(0, ...totals.values());
  const months = Array.from({ length: 12 }, (_, i) =>
    plainDate(year + "-" + String(i + 1).padStart(2, "0") + "-01"),
  );

  function move(
    event: KeyboardEvent<HTMLButtonElement>,
    date: ReturnType<typeof plainDate>,
  ) {
    const deltas: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    const delta = deltas[event.key];
    const next =
      delta !== undefined
        ? date.add({ days: delta })
        : event.key === "Home"
          ? date.with({ day: 1 })
          : event.key === "End"
            ? date.with({ day: date.daysInMonth })
            : undefined;
    if (!next) return;
    event.preventDefault();
    if (next.year !== year) return;
    const target = next.toString();
    onSelect(target);
    grid.current
      ?.querySelector<HTMLButtonElement>('[data-day="' + target + '"]')
      ?.focus();
  }

  return (
    <div className="activity-calendar" ref={grid}>
      {months.map((month) => (
        <section
          className="activity-month"
          key={month.month}
          aria-label={monthText(month.toString())}
        >
          <h3>{monthText(month.toString())}</h3>
          <div className="activity-days">
            {weekdays.map((day, index) => (
              <span key={index} aria-hidden="true">
                {day}
              </span>
            ))}
            {Array.from({ length: month.dayOfWeek - 1 }, (_, index) => (
              <span key={"gap-" + index} aria-hidden="true" />
            ))}
            {Array.from({ length: month.daysInMonth }, (_, index) => {
              const date = month.add({ days: index });
              const day = date.toString();
              const quantity = totals.get(day) ?? 0;
              const name =
                date.toLocaleString(undefined, { dateStyle: "full" }) +
                ", " +
                formatActivityQuantity(quantity, filter);
              return (
                <button
                  key={day}
                  className="activity-day"
                  type="button"
                  data-day={day}
                  data-level={quantity ? Math.ceil((quantity / max) * 4) : 0}
                  aria-label={name}
                  title={name}
                  aria-pressed={selected === day}
                  aria-current={today === day ? "date" : undefined}
                  tabIndex={selected === day ? 0 : -1}
                  onClick={() => onSelect(day)}
                  onKeyDown={(event) => move(event, date)}
                >
                  {date.day}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
