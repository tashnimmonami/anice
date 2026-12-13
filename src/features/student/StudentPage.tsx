import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { academicOf, studentHref, type Academic } from "../../domain/student";
import type { WorkspaceId } from "../../domain/workspace";
import { Button } from "../../ui/Primitives";
import { rememberWorkspace } from "../local-notes/organization";
import {
  useDashboardWorkspace,
  type DashboardData,
} from "../overview/useDashboardWorkspace";
import { AcademicEditor, type AcademicEdit } from "./AcademicEditor";
import { AcademicCalculators } from "./AcademicCalculators";
import { SubjectsLinks, Syllabus } from "./Curriculum";
import { RevisionPlanner } from "./RevisionPlanner";
import { useStudySources } from "./studySources";

const views = {
  curriculum: "Curriculum",
  revision: "Revision planner",
  calculators: "Calculators",
} as const;

function AcademicSelect({
  label,
  records,
  selected,
  change,
}: {
  label: string;
  records: Academic[];
  selected?: Academic;
  change(id: string): void;
}) {
  return (
    <label>
      {label}
      <select
        className="input"
        value={selected?.id ?? ""}
        onChange={(event) => change(event.target.value)}
        disabled={!records.length}
      >
        {!records.length && <option value="">None yet</option>}
        {records.map((record) => (
          <option value={record.id} key={record.id}>
            {record.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function StudentWorkspace({
  data,
  params,
  navigate,
}: {
  data: DashboardData;
  params: URLSearchParams;
  navigate(params: URLSearchParams): void;
}) {
  const workspace = data.workspace.id;
  const requested = params.get("view");
  const view =
    requested === "revision" || requested === "calculators"
      ? requested
      : "curriculum";
  const [edit, setEdit] = useState<AcademicEdit>();
  const rows = data.items
    .filter((item): item is Academic => item.kind === "academic")
    .sort((a, b) => a.name.localeCompare(b.name));
  const courses = academicOf(rows, "course");
  const semesters = academicOf(rows, "semester");
  const subjects = academicOf(rows, "subject");
  const wantedSubject = subjects.find(({ id }) => id === params.get("subject"));
  const wantedSemester = semesters.find(
    ({ id }) => id === (wantedSubject?.parentId ?? params.get("semester")),
  );
  const course =
    courses.find(
      ({ id }) => id === (wantedSemester?.parentId ?? params.get("course")),
    ) ?? courses[0];
  const courseSemesters = semesters.filter(
    ({ parentId }) => parentId === course?.id,
  );
  const semester =
    courseSemesters.find(({ id }) => id === wantedSemester?.id) ??
    courseSemesters[0];
  const semesterSubjects = subjects.filter(
    ({ parentId }) => parentId === semester?.id,
  );
  const subject =
    semesterSubjects.find(({ id }) => id === wantedSubject?.id) ??
    semesterSubjects[0];
  const topics = academicOf(rows, "topic").filter(
    ({ parentId }) => parentId === subject?.id,
  );
  const sources = useStudySources(data, view === "curriculum" && !!subject);
  const policy = academicOf(rows, "policy")[0];

  function select(field: "course" | "semester" | "subject", id: string) {
    const next = new URLSearchParams({ workspace, view });
    if (field === "course") next.set("course", id);
    else if (field === "semester") next.set("semester", id);
    else next.set("subject", id);
    navigate(next);
  }

  return (
    <div className="student-panels">
      <div className="task-workspace-actions">
        <label>
          Student workspace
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
              <option value={id} key={id}>
                {name || "Personal workspace"}
              </option>
            ))}
          </select>
        </label>
      </div>
      <nav
        className="task-navigation student-navigation"
        aria-label="Student views"
      >
        {Object.entries(views).map(([key, label]) => {
          const next = new URLSearchParams({ workspace, view: key });
          if (subject) next.set("subject", subject.id);
          else if (semester) next.set("semester", semester.id);
          else if (course) next.set("course", course.id);
          return (
            <Link
              className="action secondary"
              aria-current={view === key ? "page" : undefined}
              to={"/student?" + next}
              key={key}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      <section className="card student-panel" aria-label="Academic structure">
        <div className="student-structure">
          <div>
            <AcademicSelect
              label="Course"
              records={courses}
              selected={course}
              change={(id) => select("course", id)}
            />
            {view === "curriculum" && (
              <div className="actions">
                <Button
                  className="secondary"
                  onClick={() => setEdit({ type: "course" })}
                >
                  New course
                </Button>
                {course && (
                  <Button
                    className="secondary"
                    onClick={() => setEdit({ type: "course", current: course })}
                  >
                    Edit course
                  </Button>
                )}
              </div>
            )}
          </div>
          <div>
            <AcademicSelect
              label="Semester"
              records={courseSemesters}
              selected={semester}
              change={(id) => select("semester", id)}
            />
            {semester && (semester.from || semester.through) && (
              <p>
                {semester.from ?? "Start unset"} to{" "}
                {semester.through ?? "End unset"}
              </p>
            )}
            {view === "curriculum" && course && (
              <div className="actions">
                <Button
                  className="secondary"
                  onClick={() =>
                    setEdit({ type: "semester", parentId: course.id })
                  }
                >
                  New semester
                </Button>
                {semester && (
                  <Button
                    className="secondary"
                    onClick={() =>
                      setEdit({ type: "semester", current: semester })
                    }
                  >
                    Edit semester
                  </Button>
                )}
              </div>
            )}
          </div>
          <div>
            <AcademicSelect
              label="Subject"
              records={semesterSubjects}
              selected={subject}
              change={(id) => select("subject", id)}
            />
            {view === "curriculum" && semester && (
              <div className="actions">
                <Button
                  className="secondary"
                  onClick={() =>
                    setEdit({ type: "subject", parentId: semester.id })
                  }
                >
                  New subject
                </Button>
                {subject && (
                  <Button
                    className="secondary"
                    onClick={() =>
                      setEdit({ type: "subject", current: subject })
                    }
                  >
                    Edit subject
                  </Button>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
      {view === "curriculum" &&
        (subject ? (
          <>
            <section className="card student-panel">
              <div className="planning-card-heading">
                <h2>{subject.name}</h2>
                <Link
                  to={
                    "/learning?" +
                    new URLSearchParams({ workspace, subject: subject.id })
                  }
                >
                  Subject flashcards
                </Link>
                <Link to={studentHref(workspace, "calculators", subject.id)}>
                  Open calculators
                </Link>
              </div>
              <p>
                {subject.credits === undefined
                  ? "Credits pending"
                  : subject.credits + " credits"}{" "}
                ·{" "}
                {subject.grade === undefined
                  ? "Grade pending"
                  : "Grade " + subject.grade}
                {subject.omitGrade && " · Excluded from averages"}
              </p>
            </section>
            <Syllabus
              key={"syllabus-" + subject.id}
              subject={subject}
              items={rows}
              workspace={workspace}
              edit={setEdit}
            />
            <SubjectsLinks
              key={"links-" + subject.id}
              subject={subject}
              sources={sources}
              workspace={workspace}
            />
          </>
        ) : (
          <p>
            Add a course, semester and subject to organize your study materials.
          </p>
        ))}
      {view === "revision" && (
        <RevisionPlanner
          key={subject?.id ?? "none"}
          subject={subject}
          workspace={workspace}
          topics={topics}
          plans={academicOf(rows, "revision").filter(
            ({ parentId }) => parentId === subject?.id,
          )}
        />
      )}
      {view === "calculators" && (
        <AcademicCalculators
          workspace={workspace}
          policy={policy}
          course={course}
          semester={semester}
          subjects={semesterSubjects}
          courseSubjects={subjects.filter(({ parentId }) =>
            courseSemesters.some(({ id }) => id === parentId),
          )}
        />
      )}
      {edit && (
        <AcademicEditor
          workspace={workspace}
          edit={edit}
          close={() => setEdit(undefined)}
          save={(row) => {
            if (
              !edit.current &&
              (row.type === "course" ||
                row.type === "semester" ||
                row.type === "subject")
            )
              select(row.type, row.id);
          }}
        />
      )}
    </div>
  );
}

export function StudentPage() {
  const [params, setParams] = useSearchParams();
  const [attempt, setAttempt] = useState(0);
  const requested = (params.get("workspace") ?? undefined) as
    WorkspaceId | undefined;
  const result = useDashboardWorkspace(requested, attempt);
  return (
    <>
      <header className="page-heading">
        <h1>Student Mode</h1>
        <p>
          Organize your curriculum, plan revision, and calculate results using
          your institution’s rules.
        </p>
      </header>
      {result.state === "loading" && (
        <p role="status">Opening study workspace…</p>
      )}
      {result.state === "error" && (
        <div role="alert">
          <p>The study workspace could not be opened.</p>
          <Button className="secondary" onClick={() => setAttempt(attempt + 1)}>
            Retry
          </Button>
        </div>
      )}
      {result.state === "unavailable" && (
        <p>No unlocked workspaces are available.</p>
      )}
      {result.state === "ready" &&
        (requested && requested !== result.data.workspace.id ? (
          <p>
            This workspace is unavailable.{" "}
            <Link to="/student">
              Open Student Mode in an unlocked workspace
            </Link>
          </p>
        ) : (
          <StudentWorkspace
            key={result.data.workspace.id}
            data={result.data}
            params={params}
            navigate={setParams}
          />
        ))}
    </>
  );
}
