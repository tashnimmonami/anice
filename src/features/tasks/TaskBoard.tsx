import {
  quadrantLabels,
  taskQuadrants,
  taskStatuses,
  taskStatusLabels,
  type TaskFields,
  type TaskQuadrant,
  type TaskRecord,
  type TaskStatus,
} from "../../domain/tasks";
import { Button } from "../../ui/Primitives";

export function TaskBoard({
  view,
  tasks,
  saving,
  edit,
  move,
}: {
  view: "kanban" | "matrix";
  tasks: readonly TaskRecord[];
  saving: boolean;
  edit(task: TaskRecord): void;
  move(task: TaskRecord, fields: TaskFields): void;
}) {
  const kanban = view === "kanban";
  const lanes = kanban
    ? taskStatuses.map((id) => ({ id, title: taskStatusLabels[id] }))
    : [
        ...taskQuadrants.map((id) => ({ id, title: quadrantLabels[id] })),
        { id: "", title: "Unclassified" },
      ];
  return (
    <section aria-label={kanban ? "Kanban board" : "Eisenhower matrix"}>
      <h2>{kanban ? "Kanban board" : "Eisenhower matrix"}</h2>
      <div className={"task-board " + view}>
        {lanes.map(({ id, title }) => {
          const matches = tasks.filter(
            (task) => (kanban ? task.status : (task.quadrant ?? "")) === id,
          );
          return (
            <section className="card task-lane" key={id} aria-label={title}>
              <h3>{title}</h3>
              {!matches.length && <p>No tasks.</p>}
              <ul className="task-list">
                {matches.map((task) => (
                  <li key={task.id} className="task-row">
                    <strong>{task.title}</strong>
                    {!kanban && <p>{taskStatusLabels[task.status]}</p>}
                    <div className="actions">
                      <Button className="secondary" onClick={() => edit(task)}>
                        Edit task
                      </Button>
                      <label>
                        {kanban ? "Status" : "Quadrant"}
                        <select
                          className="input"
                          value={id}
                          disabled={saving}
                          aria-label={
                            (kanban ? "Status for " : "Quadrant for ") +
                            task.title
                          }
                          onChange={(event) => {
                            const value = event.target.value;
                            move(
                              task,
                              kanban
                                ? { ...task, status: value as TaskStatus }
                                : {
                                    ...task,
                                    quadrant: (value || undefined) as
                                      TaskQuadrant | undefined,
                                  },
                            );
                          }}
                        >
                          {lanes.map((lane) => (
                            <option key={lane.id} value={lane.id}>
                              {lane.title}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}
