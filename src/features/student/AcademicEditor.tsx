import type { Academic, AcademicDraft } from "../../domain/student";
import type { WorkspaceId } from "../../domain/workspace";
import { Input } from "../../ui/Primitives";
import { getLocalNotes } from "../local-notes/localNotes";
import { formValue, PlanningDialog } from "../planning/PlanningDialog";

export const academicLabels = {
  course: "course",
  semester: "semester",
  subject: "subject",
  topic: "syllabus topic",
  question: "question reference",
};
type SimpleType = keyof typeof academicLabels;

export interface AcademicEdit {
  type: SimpleType;
  current?: Academic;
  parentId?: string;
}

export function AcademicEditor({
  workspace,
  edit,
  save,
  close,
}: {
  workspace: WorkspaceId;
  edit: AcademicEdit;
  save(row: Academic): void;
  close(): void;
}) {
  const { type, current, parentId } = edit;
  const parent =
    current && "parentId" in current ? current.parentId : parentId!;
  const semester = current?.type === "semester" ? current : undefined;
  const subject = current?.type === "subject" ? current : undefined;
  return (
    <PlanningDialog
      close={close}
      title={(current ? "Edit " : "New ") + academicLabels[type]}
      save={async (form) => {
        const name = formValue(form, "name");
        const credits = formValue(form, "credits");
        let fields: AcademicDraft;
        switch (type) {
          case "course":
            fields = { type, name };
            break;
          case "semester":
            fields = {
              type,
              name,
              parentId: parent,
              from: formValue(form, "from") || undefined,
              through: formValue(form, "through") || undefined,
            };
            break;
          case "subject":
            fields = {
              type,
              name,
              parentId: parent,
              links: subject?.links ?? [],
              credits: credits ? Number(credits) : undefined,
              grade: formValue(form, "grade") || undefined,
              omitGrade: form.has("omit-grade"),
            };
            break;
          case "topic":
            fields = {
              type,
              name,
              parentId: parent,
              completed: current?.type === "topic" && current.completed,
            };
            break;
          case "question":
            fields = { type, name, parentId: parent };
            break;
        }
        save(
          await getLocalNotes().storage.saveAcademic(
            workspace,
            fields,
            current,
          ),
        );
      }}
    >
      {type === "question" ? (
        <label>
          Question reference{" "}
          <textarea
            className="input"
            name="name"
            defaultValue={current?.name}
            required
            maxLength={1000}
            rows={3}
          />
        </label>
      ) : (
        <label>
          Name{" "}
          <Input
            name="name"
            defaultValue={current?.name}
            required
            maxLength={200}
          />
        </label>
      )}
      {type === "semester" && (
        <div className="task-fields">
          <label>
            Semester start{" "}
            <Input name="from" type="date" defaultValue={semester?.from} />
          </label>
          <label>
            Semester end{" "}
            <Input
              name="through"
              type="date"
              defaultValue={semester?.through}
            />
          </label>
        </div>
      )}
      {type === "subject" && (
        <>
          <div className="task-fields">
            <label>
              Credits{" "}
              <Input
                name="credits"
                type="number"
                min={0}
                max={1000}
                step="any"
                defaultValue={subject?.credits}
              />
            </label>
            <label>
              Grade label{" "}
              <Input
                name="grade"
                maxLength={30}
                defaultValue={subject?.grade}
              />
            </label>
          </div>
          <label className="student-check">
            <input
              type="checkbox"
              name="omit-grade"
              defaultChecked={subject?.omitGrade}
            />{" "}
            Exclude this subject from GPA and CGPA
          </label>
        </>
      )}
    </PlanningDialog>
  );
}
