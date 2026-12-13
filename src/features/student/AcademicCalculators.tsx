import { useState } from "react";
import {
  attendance,
  gradeAverage,
  type Academic,
  type InstitutionRules,
  type AttendanceInput,
} from "../../domain/student";
import type { WorkspaceId } from "../../domain/workspace";
import { Button, Input } from "../../ui/Primitives";
import { getLocalNotes } from "../local-notes/localNotes";
import { formValue, PlanningDialog } from "../planning/PlanningDialog";

const excusedLabels = {
  exclude: "Exclude excused sessions",
  absent: "Count excused sessions as absent",
  present: "Count excused sessions as present",
};

function PolicyEditor({
  policy,
  workspace,
  close,
}: {
  policy?: Academic<"policy">;
  workspace: WorkspaceId;
  close(): void;
}) {
  const [grades, setGrades] = useState(() =>
    (policy?.grades ?? []).map((row, index) => ({ ...row, key: index })),
  );
  const [next, setNext] = useState(grades.length);
  return (
    <PlanningDialog
      title="Institution rules"
      close={close}
      save={async (form) => {
        const value = (key: string) => Number(formValue(form, key));
        await getLocalNotes().storage.saveAcademic(
          workspace,
          {
            type: "policy",
            name: formValue(form, "name"),
            scale: value("scale"),
            decimals: value("decimals"),
            weights: formValue(form, "weights") as InstitutionRules["weights"],
            threshold: value("threshold"),
            excused: formValue(form, "excused") as InstitutionRules["excused"],
            grades: grades.map(({ key }) => {
              const points = formValue(form, "points-" + key);
              return {
                label: formValue(form, "grade-" + key),
                points: points ? Number(points) : undefined,
              };
            }),
          },
          policy,
        );
      }}
    >
      <label>
        Institution or policy name{" "}
        <Input
          name="name"
          required
          maxLength={200}
          defaultValue={policy?.name}
        />
      </label>
      <div className="task-fields">
        <label>
          Maximum grade points{" "}
          <Input
            name="scale"
            type="number"
            min={0.01}
            max={100}
            step="any"
            required
            defaultValue={policy?.scale}
          />
        </label>
        <label>
          GPA display decimals{" "}
          <Input
            name="decimals"
            type="number"
            min={0}
            max={4}
            required
            defaultValue={policy?.decimals ?? 2}
          />
        </label>
        <label>
          Grade weighting
          <select
            className="input"
            name="weights"
            defaultValue={policy?.weights ?? "credits"}
          >
            <option value="credits">Credit weighted</option>
            <option value="equal">Equal weight per subject</option>
          </select>
        </label>
        <label>
          Minimum attendance (%)
          <Input
            name="threshold"
            type="number"
            min={0}
            max={100}
            step="0.01"
            required
            defaultValue={policy?.threshold}
          />
        </label>
        <label>
          Excused attendance
          <select
            className="input"
            name="excused"
            defaultValue={policy?.excused ?? "exclude"}
          >
            {Object.entries(excusedLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <fieldset className="student-form-fields">
        <legend>Grade mapping</legend>
        <p>
          Use the grade labels from your institution. Leave points empty to
          exclude that grade from the average.
        </p>
        {grades.map(({ key, label, points }) => (
          <div className="task-fields" key={key}>
            <label>
              Grade label{" "}
              <Input
                name={"grade-" + key}
                defaultValue={label}
                maxLength={30}
                required
              />
            </label>
            <label>
              Grade points{" "}
              <Input
                name={"points-" + key}
                type="number"
                min={0}
                max={100}
                step="any"
                defaultValue={points}
              />
            </label>
            <div>
              <Button
                className="secondary"
                onClick={() =>
                  setGrades((rows) => rows.filter((row) => row.key !== key))
                }
              >
                Remove grade
              </Button>
            </div>
          </div>
        ))}
        <div>
          <Button
            className="secondary"
            onClick={() => {
              setGrades((rows) => [
                ...rows,
                { key: next, label: "", points: undefined },
              ]);
              setNext(next + 1);
            }}
          >
            Add grade
          </Button>
        </div>
      </fieldset>
    </PlanningDialog>
  );
}

function AttendanceCalculator({ policy }: { policy: Academic<"policy"> }) {
  const [input, setInput] = useState<AttendanceInput>();
  const [error, setError] = useState("");
  const result = input ? attendance(input, policy) : undefined;
  return (
    <section className="card student-panel">
      <h2>Attendance calculator</h2>
      <p>
        {excusedLabels[policy.excused]}. Compare the unrounded percentage with
        the {policy.threshold}% threshold.
      </p>
      <form
        className="organization-form"
        onChange={() => {
          setInput(undefined);
          setError("");
        }}
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const entry = {
            present: Number(formValue(form, "present")),
            absent: Number(formValue(form, "absent")),
            excused: Number(formValue(form, "excused")),
          };
          try {
            attendance(entry, policy);
            setInput(entry);
            setError("");
          } catch (reason) {
            setError(
              reason instanceof Error
                ? reason.message
                : "Attendance could not be calculated.",
            );
          }
        }}
      >
        <div className="task-fields">
          <label>
            Present sessions{" "}
            <Input
              name="present"
              type="number"
              min={0}
              max={100000}
              defaultValue={0}
              required
            />
          </label>
          <label>
            Absent sessions{" "}
            <Input
              name="absent"
              type="number"
              min={0}
              max={100000}
              defaultValue={0}
              required
            />
          </label>
          <label>
            Excused sessions{" "}
            <Input
              name="excused"
              type="number"
              min={0}
              max={100000}
              defaultValue={0}
              required
            />
          </label>
        </div>
        <div>
          <Button className="secondary" type="submit">
            Calculate attendance
          </Button>
        </div>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div role="status">
          {result.value === undefined ? (
            <p>Enter at least one counted session to calculate attendance.</p>
          ) : (
            <>
              <p>
                <strong>{result.value.toFixed(2)}%</strong> · {result.present}{" "}
                of {result.total} counted sessions present ·{" "}
                {result.meets ? "Meets threshold" : "Below threshold"}
              </p>
              {!result.meets && (
                <p>
                  {result.needed === undefined
                    ? "A 100% threshold cannot be reached by attending more sessions with these counts."
                    : result.needed +
                      " additional attended sessions to reach the threshold, assuming no further absences."}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Average({
  name,
  scope,
  subjects,
  policy,
}: {
  name: string;
  scope?: string;
  subjects: Academic<"subject">[];
  policy: Academic<"policy">;
}) {
  const result = gradeAverage(subjects, policy);
  return (
    <section className="student-result">
      <h3>
        {name}
        {scope && " · " + scope}
      </h3>
      <p>
        {result.value === undefined
          ? "No result available"
          : result.value.toFixed(policy.decimals) + " / " + policy.scale}
      </p>
      <p>
        {result.included} included, {result.ungraded} ungraded,{" "}
        {result.excluded} excluded
      </p>
      {result.issues.length > 0 && (
        <ul className="planning-links" aria-label={name + " validation"}>
          {result.issues.map((issue, index) => (
            <li key={index}>{issue}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function AcademicCalculators({
  workspace,
  policy,
  course,
  semester,
  subjects,
  courseSubjects,
}: {
  workspace: WorkspaceId;
  policy?: Academic<"policy">;
  course?: Academic<"course">;
  semester?: Academic<"semester">;
  subjects: Academic<"subject">[];
  courseSubjects: Academic<"subject">[];
}) {
  const [edit, setEdit] = useState<{ policy?: Academic<"policy"> }>();
  return (
    <div className="student-panels">
      <section className="card student-panel">
        <div className="planning-card-heading">
          <h2>Institution rules</h2>
          <Button className="secondary" onClick={() => setEdit({ policy })}>
            {policy ? "Edit institution rules" : "Set institution rules"}
          </Button>
        </div>
        {policy ? (
          <p>
            {policy.name} ·{" "}
            {policy.weights === "credits"
              ? "Credit weighted"
              : "Equal subject weights"}{" "}
            · {policy.scale}-point scale
          </p>
        ) : (
          <p>
            Set your institution’s attendance threshold, grade mapping, and
            weighting to use the calculators.
          </p>
        )}
        {edit && (
          <PolicyEditor
            workspace={workspace}
            policy={edit.policy}
            close={() => setEdit(undefined)}
          />
        )}
      </section>
      {policy && (
        <>
          <AttendanceCalculator policy={policy} />
          <section className="card student-panel">
            <h2>GPA and CGPA</h2>
            <p>
              GPA uses the selected semester. CGPA uses individual subjects
              across the selected course. Enter grades and credits under
              Curriculum.
            </p>
            <p>
              {policy.weights === "credits"
                ? "Multiply each included grade’s points by its credits, then divide the sum by the total included credits. Zero-credit subjects are excluded."
                : "Add the points for included grades and divide by the number of included subjects."}{" "}
              Results use unrounded grade points and show {policy.decimals}{" "}
              decimal places.
            </p>
            <p>
              Ungraded subjects are omitted. Use the subject’s exclusion setting
              for repeated attempts or exemptions required by your institution.
            </p>
            <details>
              <summary>Saved grade mapping</summary>
              {policy.grades.length > 0 ? (
                <ul className="planning-links">
                  {policy.grades.map(({ label, points }) => (
                    <li key={label}>
                      {label} · {points ?? "Excluded"}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Add grade labels and points in Institution rules.</p>
              )}
            </details>
            <Average
              name="GPA"
              scope={semester?.name}
              subjects={subjects}
              policy={policy}
            />
            <Average
              name="CGPA"
              scope={course?.name}
              subjects={courseSubjects}
              policy={policy}
            />
          </section>
        </>
      )}
    </div>
  );
}
