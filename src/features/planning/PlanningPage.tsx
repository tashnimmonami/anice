import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { normalizeCountdown } from "../../domain/countdowns";
import {
  habitEntries,
  normalizePlan,
  planHref,
  planKinds,
  planMilestones,
  type Habit,
  type Milestone,
  type Plan,
  type PlanKind,
} from "../../domain/planning";
import { normalizeTask } from "../../domain/tasks";
import type { NoteRef, WorkspaceId } from "../../domain/workspace";
import { usePlanningClock } from "./usePlanningClock";
import { Button } from "../../ui/Primitives";
import {
  getLocalNotes,
  readCommittedNoteSummary,
} from "../local-notes/localNotes";
import { noteHref, rememberWorkspace } from "../local-notes/organization";
import {
  useDashboardWorkspace,
  type DashboardData,
} from "../overview/useDashboardWorkspace";
import { HabitCard, HabitEditor } from "./Habits";
import { PlanCard, PlanEditor, planLabels, type PlanningLink } from "./Plans";

function usePlanningLinks(data: DashboardData) {
  const { notes, items, workspace } = data;
  const [titles, setTitles] = useState<Map<string, string>>(new Map());
  const list = JSON.stringify(
    notes.map(({ workspaceId, noteId, modifiedAt }) => ({
      workspaceId,
      noteId,
      modifiedAt,
    })),
  );
  useEffect(() => {
    const refs = JSON.parse(list) as NoteRef[];
    let active = true;
    const { storage } = getLocalNotes();
    void Promise.all(
      refs.map(async (ref) => {
        try {
          return [
            ref.noteId,
            (await readCommittedNoteSummary(storage, ref)).title,
          ] as const;
        } catch {
          return [ref.noteId, "Untitled note"] as const;
        }
      }),
    ).then((entries) => {
      if (active) setTitles(new Map(entries));
    });
    return () => {
      active = false;
    };
  }, [list]);

  const options: PlanningLink[] = notes.map(({ noteId }) => ({
    link: { kind: "note", id: noteId },
    title: titles.get(noteId) ?? "Loading note title…",
    href: noteHref(noteId),
  }));
  const visible = new Set(notes.map(({ noteId }) => noteId));
  for (const item of items) {
    if (item.kind === "task")
      options.push({
        link: { kind: item.kind, id: item.id },
        title: normalizeTask(item).title,
        href:
          "/tasks?" +
          new URLSearchParams({ workspace: workspace.id, task: item.id }),
      });
    if (item.kind === "countdown")
      options.push({
        link: { kind: item.kind, id: item.id },
        title: normalizeCountdown(item).name,
        href:
          "/tasks?" +
          new URLSearchParams({
            workspace: workspace.id,
            target: "countdown:" + item.id,
          }),
      });
    if (item.kind === "attachment" && visible.has(item.noteId))
      options.push({
        link: { kind: "resource", id: item.id },
        title: item.name,
        href: noteHref(item.noteId),
      });
  }
  return options;
}

type Edit =
  | { kind: "habit"; habit?: Habit }
  | { kind: PlanKind; plan?: Plan; parent?: Plan; milestone?: Milestone };

function PlanningWorkspace({
  data,
  params,
  navigate,
}: {
  data: DashboardData;
  params: URLSearchParams;
  navigate(params: URLSearchParams): void;
}) {
  const workspace = data.workspace.id;
  const view = planKinds.find((kind) => kind === params.get("view")) ?? "habit";
  const itemId = params.get("item");
  const [edit, setEdit] = useState<Edit>();
  const now = usePlanningClock();
  const options = usePlanningLinks(data);
  const { items } = data;
  const entries = habitEntries(items);
  const habits = items.filter(
    (item): item is Habit =>
      item.kind === "habit" && (!itemId || item.id === itemId),
  );
  const plans = items.flatMap((item) =>
    (item.kind === "project" ||
      item.kind === "goal" ||
      item.kind === "roadmap") &&
    view === item.kind &&
    (!itemId || item.id === itemId)
      ? [normalizePlan(item)]
      : [],
  );
  const title = view === "habit" ? "habit" : planLabels[view].toLowerCase();
  const archived = plans.filter((item) => item.archived);
  function showPlan(plan: Plan) {
    navigate(new URLSearchParams(planHref(workspace, plan).split("?")[1]));
  }
  function planCard(plan: Plan) {
    return (
      <PlanCard
        key={plan.id}
        plan={plan}
        workspace={workspace}
        options={options}
        items={items}
        filtered={Boolean(itemId)}
        edit={(plan) => setEdit({ kind: plan.kind, plan })}
        editMilestone={(parent, milestone) =>
          setEdit({ kind: parent.kind, parent, milestone })
        }
      />
    );
  }
  return (
    <>
      <div className="task-workspace-actions">
        <label>
          Planning workspace
          <select
            className="input"
            value={workspace}
            onChange={(event) => {
              const workspace = event.target.value as WorkspaceId;
              rememberWorkspace(workspace);
              navigate(new URLSearchParams({ workspace, view }));
            }}
          >
            {data.workspaces.map(({ id, name }) => (
              <option key={id} value={id}>
                {name || "Personal workspace"}
              </option>
            ))}
          </select>
        </label>
        <Button className="primary" onClick={() => setEdit({ kind: view })}>
          New {title}
        </Button>
      </div>
      <nav className="task-navigation" aria-label="Planning views">
        {[
          { id: "habit", label: "Habits" },
          { id: "goal", label: "Goals" },
          { id: "roadmap", label: "Learning roadmaps" },
          { id: "project", label: "Projects" },
        ].map(({ id, label }) => (
          <Button
            key={id}
            className="secondary"
            aria-pressed={view === id && !itemId}
            onClick={() =>
              navigate(new URLSearchParams({ workspace, view: id }))
            }
          >
            {label}
          </Button>
        ))}
      </nav>
      {itemId && (
        <Link to={"/planning?" + new URLSearchParams({ workspace, view })}>
          Show all {view === "roadmap" ? "learning roadmaps" : view + "s"}
        </Link>
      )}
      {view === "habit" && !habits.length && (
        <p>{itemId ? "This habit is unavailable." : "No habits yet."}</p>
      )}
      {view !== "habit" && !plans.length && (
        <p>{itemId ? "This plan is unavailable." : "No " + title + "s yet."}</p>
      )}
      <div className="planning-grid">
        {view === "habit" &&
          habits.map((habit) => (
            <HabitCard
              key={habit.id}
              habit={habit}
              workspace={workspace}
              items={items}
              entries={entries}
              now={now}
              edit={() => setEdit({ kind: "habit", habit })}
            />
          ))}
        {plans.filter((plan) => itemId || !plan.archived).map(planCard)}
      </div>
      {!itemId && archived.length > 0 && (
        <details className="planning-archive">
          <summary>Archived {title}s</summary>
          <div className="planning-grid">{archived.map(planCard)}</div>
        </details>
      )}
      {edit &&
        (edit.kind === "habit" ? (
          <HabitEditor
            habit={edit.habit}
            workspace={workspace}
            close={() => setEdit(undefined)}
          />
        ) : (
          <PlanEditor
            kind={edit.kind}
            workspace={workspace}
            options={options}
            plan={edit.plan}
            parent={edit.parent}
            milestone={edit.milestone}
            nextOrder={
              edit.parent
                ? Math.min(
                    9999,
                    (planMilestones(edit.parent, items).at(-1)?.order ?? 0) + 1,
                  )
                : 1
            }
            close={() => setEdit(undefined)}
            open={showPlan}
          />
        ))}
    </>
  );
}

export function PlanningPage() {
  const [params, setParams] = useSearchParams();
  const [attempt, setAttempt] = useState(0);
  const result = useDashboardWorkspace(
    (params.get("workspace") ?? undefined) as WorkspaceId | undefined,
    attempt,
  );
  return (
    <>
      <header className="page-heading">
        <h1>Planning</h1>
        <p>
          Set a rhythm for habits, define goals and organize project milestones.
        </p>
      </header>
      {result.state === "loading" && (
        <p role="status">Opening planning workspace…</p>
      )}
      {result.state === "unavailable" && (
        <p>No unlocked workspaces are available.</p>
      )}
      {result.state === "error" && (
        <div role="alert">
          <p>The planning workspace could not be opened.</p>
          <Button className="secondary" onClick={() => setAttempt(attempt + 1)}>
            Retry
          </Button>
        </div>
      )}
      {result.state === "ready" && (
        <PlanningWorkspace
          key={result.data.workspace.id}
          data={result.data}
          params={params}
          navigate={setParams}
        />
      )}
    </>
  );
}
