import { Link } from "react-router";
import { dayAt } from "../../domain/tasks";
import {
  habitEntries,
  habitEntryId,
  habitOccurrence,
  habitReminder,
  normalizePlan,
  planHref,
  planMilestones,
  planningActivityId,
  type Habit,
} from "../../domain/planning";
import type { DashboardData } from "../overview/useDashboardWorkspace";
import type { DashboardSize } from "../overview/dashboardLayout";
import { usePlanningClock } from "./usePlanningClock";

function count(size: DashboardSize) {
  return size === "small" ? 3 : size === "medium" ? 5 : 8;
}

export function HabitsWidget({
  data,
  size,
}: {
  data: DashboardData;
  size: DashboardSize;
}) {
  const now = usePlanningClock();
  const entries = habitEntries(data.items);
  const completions = new Set(
    data.planningActivity
      .filter(({ source }) => source === "habit")
      .map(({ id }) => id),
  );
  const habits = data.items.filter(
    (item): item is Habit => item.kind === "habit",
  );
  const schedule = habits
    .flatMap((habit) => {
      const occurrence = habitOccurrence(
        habit,
        dayAt(now, habit.zone).toString(),
      );
      if (!occurrence) return [];
      const id = habitEntryId(habit.id, occurrence.period);
      const state = completions.has(
        planningActivityId("habit", data.workspace.id, id),
      )
        ? "completed"
        : entries.get(id)?.state === "skipped"
          ? "skipped"
          : undefined;
      return [{ habit, due: habitReminder(habit, now, entries), state }];
    })
    .sort((a, b) => Number(b.due) - Number(a.due));
  return (
    <>
      {!schedule.length && (
        <p>{habits.length ? "No habits scheduled today." : "No habits yet."}</p>
      )}
      {schedule.length > 0 && (
        <ul className="planning-links">
          {schedule.slice(0, count(size)).map(({ habit, due, state }) => (
            <li key={habit.id}>
              <Link
                to={
                  "/planning?" +
                  new URLSearchParams({
                    workspace: data.workspace.id,
                    view: "habit",
                    item: habit.id,
                  })
                }
              >
                {habit.name}
              </Link>
              {" · "}
              {due
                ? "Reminder due"
                : state === "completed"
                  ? "Completed"
                  : state === "skipped"
                    ? "Skipped"
                    : "Open"}
            </li>
          ))}
        </ul>
      )}
      <Link
        to={
          "/planning?" +
          new URLSearchParams({ workspace: data.workspace.id, view: "habit" })
        }
      >
        Open habits
      </Link>
    </>
  );
}

export function MilestonesWidget({
  data,
  size,
}: {
  data: DashboardData;
  size: DashboardSize;
}) {
  const completions = new Map(
    data.planningActivity
      .filter(({ source }) => source === "milestone")
      .map((event) => [event.reference, event]),
  );
  const plans = data.items.flatMap((item) =>
    item.kind === "project" || item.kind === "goal" || item.kind === "roadmap"
      ? [normalizePlan(item)]
      : [],
  );
  const milestones = plans
    .filter(({ archived }) => !archived)
    .flatMap((plan) =>
      planMilestones(plan, data.items).map((milestone) => ({
        milestone,
        plan,
        event: completions.get(milestone.id),
      })),
    );
  milestones.sort(
    (a, b) =>
      Number(!!a.event) - Number(!!b.event) ||
      (b.event?.at ?? 0) - (a.event?.at ?? 0),
  );
  return (
    <>
      {!milestones.length && <p>No milestones on active plans.</p>}
      {milestones.length > 0 && (
        <ul className="planning-links">
          {milestones
            .slice(0, count(size))
            .map(({ milestone, plan, event }) => (
              <li key={milestone.id}>
                <Link to={planHref(data.workspace.id, plan)}>
                  {milestone.name}
                </Link>
                {" · "}
                {plan.name}
                {" · "}
                {event ? "Completed" : "Open"}
              </li>
            ))}
        </ul>
      )}
      <Link
        to={
          "/planning?" +
          new URLSearchParams({ workspace: data.workspace.id, view: "project" })
        }
      >
        Open projects
      </Link>
    </>
  );
}
