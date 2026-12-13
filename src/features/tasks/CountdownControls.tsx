import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import {
  countdownAccents,
  countdownCategories,
  countdownStatus,
  countdownTarget,
  type Countdown,
  type CountdownFields,
  type CountdownLink,
  type CountdownWidgetSnapshot,
} from "../../domain/countdowns";
import { displayMoment } from "../../domain/tasks";
import type { WorkspaceId } from "../../domain/workspace";
import { Button, Input } from "../../ui/Primitives";
import { getLocalNotes } from "../local-notes/localNotes";

export interface CountdownLinkOption {
  link: CountdownLink;
  title: string;
  href: string;
}

const linkValue = (link: CountdownLink) => link.kind + ":" + link.id;

function LinkedItemField({
  name,
  label,
  selected,
  options,
}: {
  name: string;
  label: string;
  selected?: CountdownLink;
  options: readonly CountdownLinkOption[];
}) {
  const value = selected ? linkValue(selected) : "";
  return (
    <label>
      {label}
      <select name={name} className="input" defaultValue={value}>
        <option value="">None</option>
        {selected && !options.some(({ link }) => linkValue(link) === value) && (
          <option value={value}>Unavailable {selected.kind}</option>
        )}
        {options.map(({ link, title }) => (
          <option key={linkValue(link)} value={linkValue(link)}>
            {link.kind === "note" ? "Note" : "Task"} · {title}
          </option>
        ))}
      </select>
    </label>
  );
}

export function CountdownFormFields({
  countdown,
  zone,
  options,
}: {
  countdown?: Countdown;
  zone: string;
  options: readonly CountdownLinkOption[];
}) {
  const [category, setCategory] = useState(countdown?.category ?? "custom");
  const target = countdown?.target;
  return (
    <>
      <label>
        Countdown title
        <Input
          name="name"
          defaultValue={countdown?.name}
          required
          maxLength={100}
        />
      </label>
      <div className="task-fields">
        <label>
          Event type
          <select
            className="input"
            name="category"
            value={category}
            onChange={(event) =>
              setCategory(event.target.value as CountdownFields["category"])
            }
          >
            {Object.entries(countdownCategories).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Target date
          <Input
            name="date"
            type="date"
            required
            defaultValue={
              target?.kind === "time" ? target.local.slice(0, 10) : target?.date
            }
          />
        </label>
        <label>
          Exact time (optional)
          <Input
            name="time"
            type="time"
            defaultValue={
              target?.kind === "time" ? target.local.slice(11) : undefined
            }
          />
        </label>
        <label>
          Event time zone
          <Input
            name="zone"
            required
            maxLength={100}
            spellCheck={false}
            defaultValue={target?.zone ?? zone}
          />
        </label>
        <label>
          Accent color
          <select
            name="accent"
            className="input"
            defaultValue={countdown?.accent ?? "violet"}
          >
            {countdownAccents.map((accent) => (
              <option key={accent} value={accent}>
                {accent[0]?.toUpperCase() + accent.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <LinkedItemField
          name="linked"
          label="Linked note or task"
          selected={countdown?.linkedItem}
          options={options}
        />
        {category === "exam" && (
          <>
            <label>
              Subject
              <Input
                name="subject"
                required
                maxLength={100}
                defaultValue={countdown?.exam?.subject}
              />
            </label>
            <LinkedItemField
              name="plan"
              label="Revision plan"
              selected={countdown?.exam?.revisionPlan}
              options={options}
            />
          </>
        )}
      </div>
      <label className="checkbox-field">
        <input
          type="checkbox"
          name="hideTitle"
          defaultChecked={countdown?.hideTitle ?? true}
        />
        Hide title on public-facing widgets
      </label>
    </>
  );
}

export function readCountdownForm(
  form: FormData,
  prior?: Countdown,
): CountdownFields {
  const field = (name: string) => String(form.get(name) ?? "").trim();
  const category = field("category") as CountdownFields["category"];
  const date = field("date");
  const time = field("time");
  const zone = field("zone");
  const target = prior?.target;
  const scheduled =
    target?.kind === "time"
      ? target.local === date + "T" + time
      : target?.date === date && !time;
  function link(name: string): CountdownLink | undefined {
    const [kind, id] = field(name).split(":");
    return id && (kind === "note" || kind === "task")
      ? { kind, id }
      : undefined;
  }
  return {
    name: field("name"),
    category,
    target:
      target && scheduled && target.zone === zone
        ? target
        : countdownTarget(date, time, zone),
    accent: field("accent") as CountdownFields["accent"],
    linkedItem: link("linked"),
    exam:
      category === "exam"
        ? { subject: field("subject"), revisionPlan: link("plan") }
        : undefined,
    pinned: prior?.pinned ?? false,
    archived: prior?.archived ?? false,
    completed: prior?.completed ?? false,
    hideTitle: form.has("hideTitle"),
  };
}

function targetLabel({ target }: Countdown) {
  return target.kind === "date"
    ? target.date + " · " + target.zone
    : displayMoment(target, target.zone) + " · " + target.zone;
}

function WidgetPreview({
  workspace,
  countdown,
  now,
  working,
  run,
}: {
  workspace: WorkspaceId;
  countdown: Countdown;
  now: number;
  working: boolean;
  run(action: () => Promise<void>): Promise<void>;
}) {
  const [state, setState] = useState<{
    snapshot?: CountdownWidgetSnapshot;
    error?: string;
  }>();
  const [attempt, setAttempt] = useState(0);
  const id = countdown.id;
  useEffect(() => {
    const { storage } = getLocalNotes();
    let active = true;
    let revision = 0;
    async function read() {
      const current = ++revision;
      try {
        const grant = await storage.countdownWidgetGrant(workspace, id);
        const snapshot = grant
          ? await storage.readCountdownWidget(grant)
          : undefined;
        if (active && current === revision) setState({ snapshot });
      } catch {
        if (active && current === revision)
          setState({ error: "Widget snapshot is unavailable." });
      }
    }
    const refresh = () => {
      if (document.visibilityState === "visible") void read();
    };
    void read();
    const unsubscribe = storage.subscribe((change) => {
      if (change === "tasks" || change === "organization") void read();
    });
    const poll = window.setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(poll);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [id, workspace, attempt]);

  if (!state) return <p role="status">Loading widget snapshot…</p>;
  if (state.error)
    return (
      <div>
        <p role="alert">{state.error}</p>
        <Button
          className="secondary"
          onClick={() => {
            setState(undefined);
            setAttempt(attempt + 1);
          }}
        >
          Retry widget snapshot
        </Button>
      </div>
    );
  const snapshot = state.snapshot;
  return (
    <div className="countdown-widget-settings">
      {snapshot && (
        <div
          className="countdown-widget-preview"
          aria-label="Public-facing widget preview"
          data-accent={snapshot.accent}
        >
          <strong>
            {countdown.hideTitle
              ? "Countdown"
              : (snapshot.title ?? "Countdown")}
          </strong>
          <p>{countdownStatus(snapshot.target, snapshot.completed, now)}</p>
        </div>
      )}
      <Button
        className="secondary"
        disabled={working}
        onClick={() =>
          void run(() =>
            getLocalNotes().storage.configureCountdownWidget(
              workspace,
              countdown,
              !snapshot,
            ),
          )
        }
      >
        {snapshot ? "Revoke widget access" : "Authorize widget snapshot"}
      </Button>
      <p>
        The local snapshot supports authorized widget integrations. This page
        shows a web preview.
      </p>
    </div>
  );
}

export function CountdownDetails({
  countdown,
  workspace,
  now,
  zone,
  options,
  deleted,
}: {
  countdown: Countdown;
  workspace: WorkspaceId;
  now: number;
  zone: string;
  options: readonly CountdownLinkOption[];
  deleted(): void;
}) {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState<Countdown>();
  const { storage } = getLocalNotes();
  async function run(action: () => Promise<void>) {
    setWorking(true);
    setError("");
    try {
      await action();
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "The countdown could not be changed.",
      );
    } finally {
      setWorking(false);
    }
  }
  function update(change: Partial<CountdownFields>) {
    return run(async () => {
      await storage.saveCountdown(
        workspace,
        { ...countdown, ...change },
        countdown,
      );
    });
  }
  function linked(label: string, link?: CountdownLink) {
    if (!link) return null;
    const option = options.find(
      (entry) => linkValue(entry.link) === linkValue(link),
    );
    return (
      <p>
        {label} ·{" "}
        {option ? (
          <Link to={option.href}>{option.title}</Link>
        ) : (
          "Unavailable " + link.kind
        )}
      </p>
    );
  }
  return (
    <section
      className="card event-countdown"
      aria-label="Countdown details"
      data-accent={countdown.accent}
    >
      <h2>{countdown.name}</h2>
      <p>
        {countdownCategories[countdown.category]} · {targetLabel(countdown)}
      </p>
      <p className="event-countdown-status">
        {countdownStatus(countdown.target, countdown.completed, now)}
      </p>
      {countdown.archived && <p>Archived</p>}
      {countdown.pinned && <p>Pinned</p>}
      {linked("Linked item", countdown.linkedItem)}
      {countdown.exam && (
        <>
          <p>Subject · {countdown.exam.subject}</p>
          <Link
            to={
              "/learning?" +
              new URLSearchParams({ workspace, exam: countdown.id })
            }
          >
            Exam revision decks
          </Link>
          {countdown.exam.revisionPlan ? (
            linked("Revision plan", countdown.exam.revisionPlan)
          ) : (
            <p>No revision plan linked.</p>
          )}
        </>
      )}
      <div className="actions">
        <Button
          className="secondary"
          aria-haspopup="dialog"
          disabled={working}
          onClick={() => setEditing(countdown)}
        >
          Edit countdown
        </Button>
        <Button
          className="secondary"
          disabled={working}
          onClick={() => void update({ pinned: !countdown.pinned })}
        >
          {countdown.pinned ? "Unpin" : "Pin"}
        </Button>
        <Button
          className="secondary"
          disabled={working}
          onClick={() => void update({ archived: !countdown.archived })}
        >
          {countdown.archived ? "Restore countdown" : "Archive countdown"}
        </Button>
        <Button
          className="secondary"
          disabled={working}
          onClick={() => void update({ completed: !countdown.completed })}
        >
          {countdown.completed ? "Reopen countdown" : "Mark completed"}
        </Button>
        <Button
          className="secondary"
          disabled={working}
          onClick={() => setConfirm(true)}
        >
          Delete countdown
        </Button>
      </div>
      {editing && (
        <CountdownEditForm
          countdown={editing}
          workspace={workspace}
          zone={zone}
          options={options}
          close={() => setEditing(undefined)}
        />
      )}
      {confirm && (
        <div className="countdown-delete">
          <p>Delete this countdown? Linked notes and tasks will be kept.</p>
          <div className="actions">
            <Button
              className="danger"
              disabled={working}
              onClick={() =>
                void run(async () => {
                  await storage.deleteCountdown(workspace, countdown);
                  deleted();
                })
              }
            >
              Confirm delete countdown
            </Button>
            <Button
              className="secondary"
              disabled={working}
              onClick={() => setConfirm(false)}
            >
              Keep countdown
            </Button>
          </div>
        </div>
      )}
      {!countdown.archived && (
        <WidgetPreview
          key={countdown.revision}
          workspace={workspace}
          countdown={countdown}
          now={now}
          working={working}
          run={run}
        />
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function CountdownEditForm({
  countdown,
  workspace,
  zone,
  options,
  close,
}: {
  countdown: Countdown;
  workspace: WorkspaceId;
  zone: string;
  options: readonly CountdownLinkOption[];
  close(): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  return (
    <dialog
      ref={dialog}
      className="task-dialog"
      aria-labelledby="countdown-editor-title"
      onClose={close}
    >
      <div className="dialog-heading">
        <h2 id="countdown-editor-title">Edit countdown</h2>
        <Button className="secondary" onClick={() => dialog.current?.close()}>
          Close
        </Button>
      </div>
      <form
        className="organization-form"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          setWorking(true);
          setError("");
          const save = async () => {
            await getLocalNotes().storage.saveCountdown(
              workspace,
              readCountdownForm(data, countdown),
              countdown,
            );
            dialog.current?.close();
          };
          void save().catch((reason: unknown) => {
            setError(
              reason instanceof Error
                ? reason.message
                : "The countdown could not be saved.",
            );
            setWorking(false);
          });
        }}
      >
        <CountdownFormFields
          countdown={countdown}
          zone={zone}
          options={options}
        />
        <Button className="primary" type="submit" disabled={working}>
          Save countdown
        </Button>
        {error && <p role="alert">{error}</p>}
      </form>
    </dialog>
  );
}
