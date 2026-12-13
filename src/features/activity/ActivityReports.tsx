import { useState } from "react";
import {
  activityCategories,
  activityQuantity,
  activityStreaks,
  formatActivityQuantity,
  type ActivityEvent,
  type ActivityFilter,
} from "../../domain/activity";
import { plainDate } from "../../domain/tasks";

export const dateLabel = (day: string) =>
  plainDate(day).toLocaleString(undefined, { dateStyle: "medium" });

export function ActivityReports({
  totals,
  entries,
  year,
  today,
  filter,
}: {
  totals: ReadonlyMap<string, number>;
  entries: readonly ActivityEvent[];
  year: number;
  today: string;
  filter: ActivityFilter;
}) {
  const [period, setPeriod] = useState<"weekly" | "monthly">("monthly");
  const [showStreaks, setShowStreaks] = useState(() => {
    try {
      return localStorage.getItem("anice.activity-streaks") === "true";
    } catch {
      return false;
    }
  });
  const streaks = showStreaks
    ? activityStreaks([...totals.keys()], today)
    : undefined;
  const groups = new Map<
    string,
    { label: string; total: number; days: number }
  >();
  for (const [day, amount] of [...totals].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const date = plainDate(day);
    const start = date.subtract({ days: date.dayOfWeek - 1 });
    const end = start.add({ days: 6 });
    const key = period === "weekly" ? start.toString() : day.slice(0, 7);
    const label =
      period === "weekly"
        ? dateLabel(
            start.toString() < year + "-01-01"
              ? year + "-01-01"
              : start.toString(),
          ) +
          " – " +
          dateLabel(
            end.toString() > year + "-12-31" ? year + "-12-31" : end.toString(),
          )
        : date.toLocaleString(undefined, { month: "long" });
    const group = groups.get(key) ?? { label, total: 0, days: 0 };
    group.total += amount;
    group.days++;
    groups.set(key, group);
  }
  return (
    <div className="activity-report-layout">
      <section className="card activity-report" aria-label="Activity reports">
        <div className="activity-section-heading">
          <h2>Activity reports</h2>
          <label>
            Report period
            <select
              className="input"
              value={period}
              onChange={(event) =>
                setPeriod(event.target.value as typeof period)
              }
            >
              <option value="monthly">Monthly</option>
              <option value="weekly">Weekly</option>
            </select>
          </label>
        </div>
        {groups.size ? (
          <table className="activity-table">
            <caption className="sr-only">
              {period === "monthly" ? "Monthly" : "Weekly"} activity in {year}.
              Periods with activity.
            </caption>
            <thead>
              <tr>
                <th scope="col">Period</th>
                <th scope="col">Activity</th>
                <th scope="col">Active days</th>
              </tr>
            </thead>
            <tbody>
              {[...groups.values()].map(({ label, total, days }) => (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{formatActivityQuantity(total, filter)}</td>
                  <td>{days}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p>No activity for this filter in {year}.</p>
        )}
        <label className="activity-checkbox">
          <input
            type="checkbox"
            checked={showStreaks}
            onChange={(event) => {
              const checked = event.target.checked;
              setShowStreaks(checked);
              try {
                localStorage.setItem("anice.activity-streaks", String(checked));
              } catch {
                /* Keep the current session preference. */
              }
            }}
          />{" "}
          Show streaks
        </label>
        {streaks && (
          <dl className="activity-recap">
            {year === plainDate(today).year && (
              <div>
                <dt>Current streak this year</dt>
                <dd>{streaks.current} days</dd>
              </div>
            )}
            <div>
              <dt>Longest streak in {year}</dt>
              <dd>{streaks.longest} days</dd>
            </div>
          </dl>
        )}
      </section>
      <section className="card activity-report" aria-label="Annual recap">
        <h2>{year} recap</h2>
        <dl className="activity-recap">
          <div>
            <dt>Active days</dt>
            <dd>
              {
                new Set(
                  entries
                    .filter(({ excluded }) => !excluded)
                    .map(({ day }) => day),
                ).size
              }
            </dd>
          </div>
          <div>
            <dt>Focus time</dt>
            <dd>
              {formatActivityQuantity(
                entries.reduce(
                  (sum, event) =>
                    sum +
                    (activityQuantity(event, "focus") ? event.quantity : 0),
                  0,
                ),
                "study",
              )}
            </dd>
          </div>
          {Object.entries(activityCategories).map(([key, label]) => {
            const category = key as Exclude<ActivityFilter, "all">;
            const quantity = entries.reduce(
              (sum, entry) => sum + activityQuantity(entry, category),
              0,
            );
            return (
              <div key={category}>
                <dt>{label}</dt>
                <dd>{formatActivityQuantity(quantity, category)}</dd>
              </div>
            );
          })}
        </dl>
      </section>
    </div>
  );
}
