import { useId, useState } from "react";
import { Link } from "react-router";
import {
  linksProgress,
  planHref,
  planMilestones,
  planProgress,
  resourceUrl,
  type Milestone,
  type MilestoneFields,
  type Plan,
  type PlanKind,
  type PlanLink,
  type PlanRule,
  type Resource,
} from "../../domain/planning";
import type { WorkspaceId, WorkspaceItem } from "../../domain/workspace";
import { Button, Input } from "../../ui/Primitives";
import { getLocalNotes } from "../local-notes/localNotes";
import { formValue, PlanningDialog } from "./PlanningDialog";

export const planLabels: Record<PlanKind, string> = {
  goal: "Goal",
  roadmap: "Learning roadmap",
  project: "Project",
};
const ruleLabels: Record<PlanRule, string> = {
  manual: "Explicit confirmation",
  linked: "All linked tasks and countdowns",
  milestones: "All milestones in this plan",
};
export type PlanningLink = { link: PlanLink; title: string; href: string };
export const linkLabels: Record<PlanLink["kind"], string> = {
  note: "Note",
  task: "Task",
  countdown: "Countdown",
  resource: "Attachment",
};

function linkKey(link: PlanLink) {
  return link.kind + ":" + link.id;
}

export function PlanEditor({
  plan,
  kind,
  parent,
  milestone,
  nextOrder,
  workspace,
  options,
  close,
  open,
}: {
  plan?: Plan;
  kind: PlanKind;
  parent?: Plan;
  milestone?: Milestone;
  nextOrder: number;
  workspace: WorkspaceId;
  options: readonly PlanningLink[];
  close(): void;
  open(plan: Plan): void;
}) {
  const existing = milestone ?? plan;
  const title = parent ? "milestone" : planLabels[kind].toLowerCase();
  const [rule, setRule] = useState<PlanRule>(
    existing?.rule ?? (parent ? "manual" : "milestones"),
  );
  const [resources, setResources] = useState(
    (existing?.resources ?? []).map((resource, index) => ({
      ...resource,
      key: index,
    })),
  );
  const [next, setNext] = useState(resources.length);
  const [links, setLinks] = useState(existing?.links ?? []);
  const unavailable = links.filter(
    (link) => !options.some((option) => linkKey(option.link) === linkKey(link)),
  );
  function toggle(link: PlanLink) {
    setLinks((current) =>
      current.some((item) => linkKey(item) === linkKey(link))
        ? current.filter((item) => linkKey(item) !== linkKey(link))
        : [...current, link],
    );
  }
  return (
    <PlanningDialog
      title={(existing ? "Edit " : "New ") + title}
      close={close}
      save={async (form) => {
        const fields = {
          name: formValue(form, "name"),
          links,
          resources: resources.map(({ key }) => ({
            title: formValue(form, "title-" + key),
            url: formValue(form, "url-" + key),
          })),
        };
        const { storage } = getLocalNotes();
        if (parent) {
          await storage.saveMilestone(
            workspace,
            parent,
            {
              ...fields,
              rule: rule as MilestoneFields["rule"],
              order: Number(formValue(form, "order")),
            },
            milestone,
          );
        } else {
          const assessment = formValue(form, "assessment");
          const saved = await storage.savePlan(
            workspace,
            kind,
            {
              ...fields,
              rule,
              confirmed: rule === "manual" && form.has("confirmed"),
              archived: plan?.archived ?? false,
              assessment: assessment === "" ? undefined : Number(assessment),
            },
            plan,
          );
          open(saved);
        }
      }}
    >
      <label>
        Name{" "}
        <Input
          name="name"
          defaultValue={existing?.name}
          required
          maxLength={200}
        />
      </label>
      {parent && (
        <label>
          Milestone order
          <Input
            name="order"
            type="number"
            min={1}
            max={9999}
            required
            defaultValue={milestone?.order ?? nextOrder}
          />
        </label>
      )}
      <label>
        Completion rule
        <select
          className="input"
          value={rule}
          onChange={(event) => setRule(event.target.value as PlanRule)}
        >
          <option value="manual">{ruleLabels.manual}</option>
          <option value="linked">{ruleLabels.linked}</option>
          {!parent && (
            <option value="milestones">{ruleLabels.milestones}</option>
          )}
        </select>
      </label>
      {rule === "linked" && (
        <p>
          A repeating task counts after its first saved completion. Countdown
          dates count when marked complete.
        </p>
      )}
      {parent && <p>Record milestone completion once its rule is met.</p>}
      {!parent && rule === "manual" && (
        <label className="planning-checkbox">
          <input
            type="checkbox"
            name="confirmed"
            defaultChecked={plan?.confirmed}
          />{" "}
          Confirm completion
        </label>
      )}
      {!parent && (
        <label>
          Self-assessed progress (%)
          <Input
            name="assessment"
            type="number"
            min={0}
            max={100}
            placeholder="Optional"
            defaultValue={plan?.assessment}
          />
        </label>
      )}
      <details open={rule === "linked" ? true : undefined}>
        <summary>Link workspace items</summary>
        <fieldset className="task-link-options">
          <legend>Notes, tasks, countdowns and attachments</legend>
          {!options.length && !unavailable.length && (
            <p>No workspace items are available.</p>
          )}
          {options.map(({ link, title }) => (
            <label key={linkKey(link)}>
              <input
                type="checkbox"
                checked={links.some((item) => linkKey(item) === linkKey(link))}
                onChange={() => toggle(link)}
              />{" "}
              {linkLabels[link.kind]} · {title}
            </label>
          ))}
          {unavailable.map((link) => (
            <label key={linkKey(link)}>
              <input type="checkbox" checked onChange={() => toggle(link)} />{" "}
              Unavailable {linkLabels[link.kind].toLowerCase()}
            </label>
          ))}
        </fieldset>
      </details>
      <fieldset className="planning-resources">
        <legend>Resource links</legend>
        {resources.map(({ title, url, key }) => (
          <div className="task-fields" key={key}>
            <label>
              Resource title{" "}
              <Input
                name={"title-" + key}
                defaultValue={title}
                required
                maxLength={200}
              />
            </label>
            <label>
              Resource URL{" "}
              <Input
                name={"url-" + key}
                type="url"
                defaultValue={url}
                required
                maxLength={2048}
              />
            </label>
            <Button
              className="secondary"
              onClick={() =>
                setResources((rows) => rows.filter((row) => row.key !== key))
              }
            >
              Remove resource
            </Button>
          </div>
        ))}
        <Button
          className="secondary"
          onClick={() => {
            setResources((rows) => [
              ...rows,
              { key: next, title: "", url: "" },
            ]);
            setNext(next + 1);
          }}
        >
          Add resource link
        </Button>
      </fieldset>
    </PlanningDialog>
  );
}

function Links({
  links,
  resources,
  options,
}: {
  links: readonly PlanLink[];
  resources: readonly Resource[];
  options: readonly PlanningLink[];
}) {
  if (!links.length && !resources.length) return null;
  return (
    <ul className="planning-links" aria-label="Linked items and resources">
      {links.map((link) => {
        const option = options.find(
          (item) => linkKey(item.link) === linkKey(link),
        );
        return (
          <li key={linkKey(link)}>
            {option ? (
              <Link to={option.href}>
                {linkLabels[link.kind]} · {option.title}
              </Link>
            ) : (
              "Unavailable " + linkLabels[link.kind].toLowerCase()
            )}
          </li>
        );
      })}
      {resources.map(({ title, url }, index) => (
        <li key={index}>
          <a href={resourceUrl(url)} target="_blank" rel="noreferrer">
            {title} (external)
          </a>
        </li>
      ))}
    </ul>
  );
}

export function PlanCard({
  plan,
  workspace,
  items,
  options,
  edit,
  editMilestone,
  filtered,
}: {
  plan: Plan;
  workspace: WorkspaceId;
  items: readonly WorkspaceItem[];
  options: readonly PlanningLink[];
  edit(plan: Plan): void;
  editMilestone(plan: Plan, milestone?: Milestone): void;
  filtered: boolean;
}) {
  const headingId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const { done, total } = planProgress(plan, items);
  const milestones = planMilestones(plan, items);
  async function act(command: () => Promise<unknown>) {
    setPending(true);
    setError("");
    try {
      await command();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "This plan could not be updated.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="card planning-card" aria-labelledby={headingId}>
      <div className="planning-card-heading">
        <div>
          <h2 id={headingId}>{plan.name}</h2>
          <p>
            {ruleLabels[plan.rule]}
            {plan.archived && " · Archived"}
          </p>
        </div>
        <div className="actions">
          <Button className="secondary" onClick={() => edit(plan)}>
            Edit {planLabels[plan.kind].toLowerCase()}
          </Button>
          <Button
            className="secondary"
            disabled={pending}
            onClick={() =>
              void act(() =>
                getLocalNotes().storage.savePlan(
                  workspace,
                  plan.kind,
                  { ...plan, archived: !plan.archived },
                  plan,
                ),
              )
            }
          >
            {plan.archived ? "Restore" : "Archive"}{" "}
            {planLabels[plan.kind].toLowerCase()}
          </Button>
        </div>
      </div>
      <p>
        Measured completion ·{" "}
        {total ? `${done} of ${total} complete` : "No milestones defined"}
        {total > 0 && (
          <progress aria-label="Measured completion" value={done} max={total} />
        )}
      </p>
      {plan.assessment !== undefined && (
        <p>Self-assessed progress · {plan.assessment}%</p>
      )}
      <Links options={options} links={plan.links} resources={plan.resources} />
      <div className="planning-card-heading">
        <h3>{plan.kind === "roadmap" ? "Roadmap steps" : "Milestones"}</h3>
        {!plan.archived && (
          <Button className="secondary" onClick={() => editMilestone(plan)}>
            Add milestone
          </Button>
        )}
      </div>
      {!milestones.length && <p>No milestones yet.</p>}
      {milestones.length > 0 && (
        <ol className="task-list">
          {milestones.map((milestone) => {
            const completed = milestone.completedAt !== undefined;
            const linked = milestone.rule === "linked";
            const progress =
              linked && !completed
                ? linksProgress(milestone.links, items)
                : undefined;
            const ready = !progress || progress.done === progress.total;
            return (
              <li className="task-row" key={milestone.id}>
                <h4>{milestone.name}</h4>
                <p>
                  {ruleLabels[milestone.rule]} ·{" "}
                  {completed
                    ? "Completed " +
                      new Date(milestone.completedAt!).toLocaleDateString()
                    : progress
                      ? `${progress.done} of ${progress.total} complete`
                      : "Open"}
                </p>
                <Links
                  options={options}
                  links={milestone.links}
                  resources={milestone.resources}
                />
                {!completed && !plan.archived && (
                  <div className="actions">
                    <Button
                      className="primary"
                      disabled={pending || !ready}
                      onClick={() =>
                        void act(() =>
                          getLocalNotes().storage.completeMilestone(
                            workspace,
                            milestone,
                          ),
                        )
                      }
                    >
                      Complete milestone
                    </Button>
                    <Button
                      className="secondary"
                      onClick={() => editMilestone(plan, milestone)}
                    >
                      Edit milestone
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {plan.history.length > 0 && (
        <details>
          <summary>Previous completion rules and results</summary>
          <ul className="planning-links">
            {[...plan.history].reverse().map((snapshot, index) => (
              <li key={index}>
                {new Date(snapshot.at).toLocaleString()} ·{" "}
                {ruleLabels[snapshot.rule]} · {snapshot.done} of{" "}
                {snapshot.total} complete
                {snapshot.links && (
                  <Links
                    options={options}
                    links={snapshot.links}
                    resources={[]}
                  />
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      <div className="actions">
        {!filtered && (
          <Link to={planHref(workspace, plan)}>
            Open {planLabels[plan.kind].toLowerCase()}
          </Link>
        )}
        {plan.kind === "project" && (
          <Link
            to={
              "/tasks?" +
              new URLSearchParams({
                workspace,
                target: "project:" + plan.id,
                view: "kanban",
              })
            }
          >
            Open project board
          </Link>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
