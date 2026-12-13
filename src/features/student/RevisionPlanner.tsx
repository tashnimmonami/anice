import { Link } from "react-router";
import { useState } from "react";
import {
  availableRevisionDays,
  revisionSchedule,
  type Academic,
  type AcademicDraft,
} from "../../domain/student";
import { dayAt, localZone } from "../../domain/tasks";
import type { WorkspaceId } from "../../domain/workspace";
import { systemClock } from "../../platform/clock";
import { Button, Input } from "../../ui/Primitives";
import { getLocalNotes } from "../local-notes/localNotes";
import { formValue } from "../planning/PlanningDialog";

const weekdays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

function Schedule({
  workspace,
  entries,
  topics,
}: {
  workspace: WorkspaceId;
  entries: ReturnType<typeof revisionSchedule>;
  topics: Academic<"topic">[];
}) {
  const names = new Map(topics.map(({ id, name }) => [id, name]));
  const dates = new Map<string, string[]>();
  for (const { date, topicId } of entries) {
    const day = dates.get(date) ?? [];
    day.push(topicId);
    dates.set(date, day);
  }
  return (
    <ol className="planning-links">
      {[...dates]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, ids]) => (
          <li key={date}>
            <time dateTime={date}>{date}</time>
            <ul>
              {ids.map((id) => (
                <li key={id}>
                  <Link
                    to={
                      "/graph?" + new URLSearchParams({ workspace, topic: id })
                    }
                  >
                    {names.get(id) ?? "Unavailable topic"}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
    </ol>
  );
}

export function RevisionPlanner({
  subject,
  workspace,
  topics,
  plans,
}: {
  subject?: Academic<"subject">;
  workspace: WorkspaceId;
  topics: Academic<"topic">[];
  plans: Academic<"revision">[];
}) {
  const [current, setCurrent] = useState<Academic<"revision">>();
  const [editor, setEditor] = useState(0);
  const [draft, setDraft] = useState<AcademicDraft<"revision">>();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState(false);
  if (!subject)
    return <p>Create and select a subject in Curriculum to plan revision.</p>;
  if (!topics.length)
    return (
      <p>Add syllabus topics for {subject.name} before planning revision.</p>
    );
  const subjectId = subject.id;
  const previewDays = draft ? availableRevisionDays(draft) : [];
  const today = dayAt(systemClock.wallTimeMs(), localZone());
  function edit(plan?: Academic<"revision">) {
    setCurrent(plan);
    setEditor(editor + 1);
    setDraft(undefined);
    setSaved(false);
    setError("");
  }
  async function save() {
    if (!draft || pending) return;
    setPending(true);
    setError("");
    try {
      await getLocalNotes().storage.saveAcademic(workspace, draft, current);
      edit();
      setSaved(true);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The revision plan could not be saved.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="student-panels">
      <section className="card student-panel">
        <h2>{current ? "Edit revision plan" : "New revision plan"}</h2>
        <p>
          Topics have equal weight. The planner spreads selected topics in the
          order shown across available days. Review the dates before saving.
        </p>
        <form
          className="organization-form"
          key={editor}
          onChange={() => {
            setDraft(undefined);
            setError("");
            setSaved(false);
          }}
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const fields: AcademicDraft<"revision"> = {
              type: "revision",
              parentId: subjectId,
              name: formValue(data, "name"),
              from: formValue(data, "from"),
              through: formValue(data, "through"),
              weekdays: data.getAll("weekday").map(Number),
              topicIds: data.getAll("topic").map(String),
              moves: [],
              excluded: formValue(data, "excluded")
                .split(/[\s,]+/)
                .filter(Boolean),
            };
            setError("");
            try {
              const available = new Set(availableRevisionDays(fields));
              const selected = new Set(fields.topicIds);
              fields.moves =
                current?.moves.filter(
                  ({ topicId, date }) =>
                    selected.has(topicId) && available.has(date),
                ) ?? [];
              revisionSchedule(fields);
              setDraft(fields);
            } catch (reason) {
              setError(
                reason instanceof Error
                  ? reason.message
                  : "The schedule could not be calculated.",
              );
            }
          }}
        >
          <fieldset className="student-form-fields" disabled={pending}>
            <label>
              Plan name{" "}
              <Input
                name="name"
                defaultValue={current?.name}
                required
                maxLength={200}
              />
            </label>
            <div className="task-fields">
              <label>
                Start date{" "}
                <Input
                  name="from"
                  type="date"
                  required
                  defaultValue={current?.from ?? today.toString()}
                />
              </label>
              <label>
                End date{" "}
                <Input
                  name="through"
                  type="date"
                  required
                  defaultValue={
                    current?.through ?? today.add({ days: 6 }).toString()
                  }
                />
              </label>
            </div>
            <fieldset className="task-link-options">
              <legend>Available weekdays</legend>
              {weekdays.map((day, index) => (
                <label key={day}>
                  <input
                    type="checkbox"
                    name="weekday"
                    value={index + 1}
                    defaultChecked={
                      current?.weekdays.includes(index + 1) ?? true
                    }
                  />{" "}
                  {day}
                </label>
              ))}
            </fieldset>
            <label>
              Excluded dates (YYYY-MM-DD, separated by commas)
              <Input
                name="excluded"
                defaultValue={current?.excluded.join(", ")}
              />
            </label>
            <fieldset className="task-link-options">
              <legend>Topics to revise</legend>
              {topics.map((topic) => (
                <label key={topic.id}>
                  <input
                    type="checkbox"
                    name="topic"
                    value={topic.id}
                    defaultChecked={
                      current?.topicIds.includes(topic.id) ?? false
                    }
                  />{" "}
                  {topic.name}
                </label>
              ))}
            </fieldset>
            <div className="actions">
              <Button type="submit" className="secondary">
                Preview schedule
              </Button>
              {current && (
                <Button className="secondary" onClick={() => edit()}>
                  Cancel edit
                </Button>
              )}
            </div>
          </fieldset>
        </form>
        {error && <p role="alert">{error}</p>}
        {draft && (
          <>
            <h3>Schedule preview</h3>
            <div className="task-fields">
              {revisionSchedule(draft).map(({ topicId, date }) => (
                <label key={topicId}>
                  {"Revision date for " +
                    (topics.find(({ id }) => id === topicId)?.name ?? "topic")}
                  <select
                    className="input"
                    disabled={pending}
                    value={date}
                    onChange={(event) => {
                      setDraft({
                        ...draft,
                        moves: [
                          ...draft.moves.filter(
                            (entry) => entry.topicId !== topicId,
                          ),
                          { topicId, date: event.target.value },
                        ],
                      });
                    }}
                  >
                    {previewDays.map((day) => (
                      <option value={day} key={day}>
                        {day}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div>
              <Button
                className="primary"
                disabled={pending}
                onClick={() => void save()}
              >
                {pending ? "Saving…" : "Save revision plan"}
              </Button>
            </div>
          </>
        )}
        {saved && <p role="status">Revision plan saved.</p>}
      </section>
      {plans.length > 0 && (
        <section className="card student-panel">
          <h2>Saved revision plans</h2>
          <ul className="task-list">
            {plans.map((plan) => (
              <li className="task-row student-panel" key={plan.id}>
                <div className="planning-card-heading">
                  <h3>{plan.name}</h3>
                  <Button
                    className="secondary"
                    disabled={pending}
                    onClick={() => edit(plan)}
                  >
                    Edit revision plan
                  </Button>
                </div>
                <Schedule
                  workspace={workspace}
                  entries={revisionSchedule(plan)}
                  topics={topics}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
