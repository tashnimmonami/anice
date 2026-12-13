import { useState } from "react";
import { Link } from "react-router";
import {
  academicOf,
  studentHref,
  studyLinks,
  type Academic,
  type StudyLink,
} from "../../domain/student";
import type { WorkspaceId } from "../../domain/workspace";
import { Button } from "../../ui/Primitives";
import { getLocalNotes } from "../local-notes/localNotes";
import { PlanningDialog } from "../planning/PlanningDialog";
import { type AcademicEdit } from "./AcademicEditor";
import { studyKey, studyLabels, type StudySource } from "./studySources";

export function SubjectsLinks({
  subject,
  sources,
  workspace,
}: {
  subject: Academic<"subject">;
  sources: StudySource[];
  workspace: WorkspaceId;
}) {
  const [editing, setEditing] = useState<Academic<"subject">>();
  const [links, setLinks] = useState(subject.links);
  const [type, setType] = useState<StudyLink["type"]>("notebook");
  const [candidate, setCandidate] = useState("");
  const byKey = new Map(
    sources.map((source) => [studyKey(source.link), source]),
  );
  const options = sources.filter(
    (source) =>
      source.link.type === type &&
      !links.some((link) => studyKey(link) === studyKey(source.link)),
  );
  const label = (link: StudyLink) => {
    const found = byKey.get(studyKey(link));
    return found?.title ?? "Unavailable item";
  };
  return (
    <section className="card student-panel">
      <div className="planning-card-heading">
        <h3>Linked study items</h3>
        <Button
          className="secondary"
          onClick={() => {
            setLinks(subject.links);
            setCandidate("");
            setEditing(subject);
          }}
        >
          Manage study links
        </Button>
      </div>
      {subject.links.length ? (
        <ul className="planning-links">
          {subject.links.map((link) => {
            const found = byKey.get(studyKey(link));
            return (
              <li key={studyKey(link)}>
                {studyLabels[link.type]} ·{" "}
                {found ? (
                  <Link to={found.href}>{found.title}</Link>
                ) : (
                  "Unavailable item"
                )}
                {found?.detail && <span> · {found.detail}</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p>
          Link notebooks, lecture notes, assignments, examinations, deadlines,
          focus sessions or learning plans from this workspace.
        </p>
      )}
      {editing && (
        <PlanningDialog
          title="Manage study links"
          close={() => setEditing(undefined)}
          save={async () => {
            await getLocalNotes().storage.saveAcademic(
              workspace,
              { ...editing, links },
              editing,
            );
          }}
        >
          <div className="task-fields">
            <label>
              Link type
              <select
                className="input"
                value={type}
                onChange={(event) => {
                  setType(event.target.value as StudyLink["type"]);
                  setCandidate("");
                }}
              >
                {studyLinks.map((key) => (
                  <option key={key} value={key}>
                    {studyLabels[key]}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Workspace record
              <select
                className="input"
                value={candidate}
                onChange={(event) => setCandidate(event.target.value)}
              >
                <option value="">
                  {options.length ? "Choose an item" : "No available items"}
                </option>
                {options.map((source) => (
                  <option
                    key={studyKey(source.link)}
                    value={studyKey(source.link)}
                  >
                    {source.title}
                    {source.link.type === "focus" && source.detail
                      ? " · " + source.detail
                      : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <Button
              className="secondary"
              disabled={!byKey.has(candidate)}
              onClick={() => {
                const source = byKey.get(candidate);
                if (
                  source &&
                  !links.some((link) => studyKey(link) === candidate)
                ) {
                  setLinks([...links, source.link]);
                  setCandidate("");
                }
              }}
            >
              Add link
            </Button>
          </div>
          {links.length > 0 && (
            <ul className="planning-links">
              {links.map((link) => (
                <li key={studyKey(link)}>
                  {studyLabels[link.type]} · {label(link)}{" "}
                  <Button
                    className="secondary"
                    aria-label={
                      "Remove " + studyLabels[link.type] + " · " + label(link)
                    }
                    onClick={() =>
                      setLinks(
                        links.filter(
                          (item) => studyKey(item) !== studyKey(link),
                        ),
                      )
                    }
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </PlanningDialog>
      )}
      <div className="actions student-source-links">
        <Link to={"/notes?" + new URLSearchParams({ workspace })}>
          Notes and notebooks
        </Link>
        <Link to={"/tasks?" + new URLSearchParams({ workspace })}>
          Tasks and assignments
        </Link>
        <Link
          to={
            "/tasks?" + new URLSearchParams({ workspace, view: "countdowns" })
          }
        >
          Countdowns and examinations
        </Link>
        <Link to="/timing">Focus sessions</Link>
        <Link
          to={
            "/planning?" + new URLSearchParams({ workspace, view: "roadmap" })
          }
        >
          Learning roadmaps
        </Link>
      </div>
    </section>
  );
}

export function Syllabus({
  subject,
  items,
  workspace,
  edit,
}: {
  subject: Academic<"subject">;
  items: Academic[];
  workspace: WorkspaceId;
  edit(change: AcademicEdit): void;
}) {
  const topics = academicOf(items, "topic")
    .filter(({ parentId }) => parentId === subject.id)
    .sort((a, b) => a.name.localeCompare(b.name));
  const questions = academicOf(items, "question");
  const done = topics.filter(({ completed }) => completed).length;
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  async function mark(topic: Academic<"topic">, completed: boolean) {
    setPending(topic.id);
    setError("");
    try {
      await getLocalNotes().storage.saveAcademic(
        workspace,
        { ...topic, completed },
        topic,
      );
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The syllabus could not be updated.",
      );
    } finally {
      setPending("");
    }
  }
  return (
    <section className="card student-panel">
      <div className="planning-card-heading">
        <h3>Syllabus</h3>
        <Button
          className="secondary"
          onClick={() => edit({ type: "topic", parentId: subject.id })}
        >
          New syllabus topic
        </Button>
      </div>
      {topics.length ? (
        <>
          <p role="status">
            {done} of {topics.length} topics complete
          </p>
          <progress
            value={done}
            max={topics.length}
            aria-label="Syllabus completion"
          />
          <ul className="task-list">
            {topics.map((topic) => (
              <li className="task-row student-panel" key={topic.id}>
                <div className="planning-card-heading">
                  <label className="student-check">
                    <input
                      type="checkbox"
                      checked={topic.completed}
                      disabled={!!pending}
                      onChange={(event) =>
                        void mark(topic, event.target.checked)
                      }
                    />{" "}
                    {topic.name}
                  </label>
                  <Button
                    className="secondary"
                    onClick={() => edit({ type: "topic", current: topic })}
                  >
                    Edit topic
                  </Button>
                </div>
                <details>
                  <summary>Question references</summary>
                  <ul className="planning-links">
                    {questions
                      .filter(({ parentId }) => parentId === topic.id)
                      .map((question) => (
                        <li key={question.id}>
                          {question.name}{" "}
                          <Button
                            className="secondary"
                            onClick={() =>
                              edit({ type: "question", current: question })
                            }
                          >
                            Edit question
                          </Button>
                        </li>
                      ))}
                  </ul>
                  <Button
                    className="secondary"
                    onClick={() =>
                      edit({ type: "question", parentId: topic.id })
                    }
                  >
                    Add question reference
                  </Button>
                </details>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>Add a topic to track syllabus completion.</p>
      )}
      {error && <p role="alert">{error}</p>}
      <Link to={studentHref(workspace, "revision", subject.id)}>
        Plan revision for this subject
      </Link>
    </section>
  );
}
