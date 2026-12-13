import {
  useEffect,
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import * as Y from "yjs";
import { Link } from "react-router";
import type {
  ContainerId,
  LocalWorkspace,
  NoteRecord,
  SmartFilter,
  WorkspaceId,
  WorkspacePreferences,
} from "../../domain/workspace";
import { Button, Dialog, Input } from "../../ui/Primitives";
import { getLocalNotes, storageMessage, type NoteSession } from "./localNotes";
import {
  builtInTemplates,
  collectionRows,
  collections,
  defaultSmartFilter,
  noteHref,
  localDay,
  noteTags,
  parseTags,
  type BuiltInTemplate,
  type Collection,
  type NoteLinkTarget,
  type NoteSummary,
  type SavedTemplate,
  type SmartFolder,
} from "./organization";

export const organizationError = (error: unknown) =>
  error instanceof Error && !(error instanceof DOMException)
    ? error.message
    : storageMessage(error);

const labelWorkspace = (workspace: LocalWorkspace) =>
  workspace.name || "Personal workspace";

function WorkspaceOptions({
  workspaces,
}: {
  workspaces: readonly LocalWorkspace[];
}) {
  return workspaces.map((workspace) => (
    <option key={workspace.id} value={workspace.id}>
      {labelWorkspace(workspace)}
    </option>
  ));
}

function ContainerOptions({ items }: { items: readonly Collection[] }) {
  return collectionRows(items).map(({ item, depth }) => (
    <option key={item.id} value={item.id}>
      {"· ".repeat(Math.min(depth, 8))}
      {item.name}
    </option>
  ));
}

function useAction() {
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  async function act(work: () => Promise<void>) {
    if (working) return;
    setWorking(true);
    setError("");
    try {
      await work();
    } catch (error) {
      setError(organizationError(error));
    } finally {
      setWorking(false);
    }
  }
  return { act, working, error };
}

function NamedForm({
  label,
  initial = "",
  submitLabel,
  onSubmit,
  children,
}: {
  label: string;
  initial?: string;
  submitLabel: string;
  onSubmit: (name: string) => Promise<void>;
  children?: ReactNode;
}) {
  const { act, working, error } = useAction();
  return (
    <form
      className="organization-form"
      onSubmit={(event) => {
        event.preventDefault();
        const field = new FormData(event.currentTarget).get("name");
        if (typeof field === "string") void act(() => onSubmit(field.trim()));
      }}
    >
      <label>
        {label}
        <Input name="name" required maxLength={100} defaultValue={initial} />
      </label>
      {children}
      {error && <p role="alert">{error}</p>}
      <Button type="submit" className="primary" disabled={working}>
        {submitLabel}
      </Button>
    </form>
  );
}

export function WorkspaceChooser({
  workspaces,
  workspace,
  onSelect,
}: {
  workspaces: readonly LocalWorkspace[];
  workspace: LocalWorkspace;
  onSelect: (id: WorkspaceId) => void;
}) {
  const id = useId();
  return (
    <div className="organization-workspace">
      <label htmlFor={id}>Workspace</label>
      <select
        className="input"
        id={id}
        value={workspace.id}
        onChange={(event) => onSelect(event.target.value as WorkspaceId)}
      >
        <WorkspaceOptions workspaces={workspaces} />
      </select>
      <div className="organization-actions">
        <Dialog
          title="New workspace"
          trigger="New workspace"
          triggerClassName="secondary"
        >
          {(close) => (
            <NamedForm
              label="Workspace name"
              submitLabel="Create workspace"
              onSubmit={async (name) => {
                if (!name) throw new Error("Enter a workspace name.");
                const created =
                  await getLocalNotes().storage.createWorkspace(name);
                close();
                onSelect(created.id);
              }}
            />
          )}
        </Dialog>
        <Dialog
          key={workspace.id + labelWorkspace(workspace)}
          title="Rename workspace"
          trigger="Rename workspace"
          triggerClassName="secondary"
        >
          {(close) => (
            <NamedForm
              label="Workspace name"
              initial={labelWorkspace(workspace)}
              submitLabel="Save workspace name"
              onSubmit={async (name) => {
                if (!name) throw new Error("Enter a workspace name.");
                await getLocalNotes().storage.updateWorkspace(workspace.id, {
                  name,
                });
                close();
              }}
            />
          )}
        </Dialog>
      </div>
    </div>
  );
}

function CreateCollection({
  workspace,
  kind,
  items,
  parent,
  onSelect,
}: {
  workspace: WorkspaceId;
  kind: "notebook" | "folder";
  items: readonly Collection[];
  parent?: ContainerId;
  onSelect: (id: string) => void;
}) {
  const { working, error, act } = useAction();
  const title = kind === "folder" ? "New folder" : "New notebook";
  return (
    <Dialog title={title} trigger={title} triggerClassName="secondary">
      {(close) => (
        <form
          className="organization-form"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const name = String(data.get("name") ?? "").trim();
            const parentId = String(data.get("parent") ?? "") as ContainerId;
            void act(async () => {
              if (!name) throw new Error("Enter a name.");
              const item = await getLocalNotes().storage.createItem(
                workspace,
                kind === "notebook"
                  ? { kind, name }
                  : { kind, name, parentId: parentId || undefined },
              );
              close();
              onSelect("container:" + item.id);
            });
          }}
        >
          <label>
            {kind === "folder" ? "Folder name" : "Notebook name"}
            <Input name="name" required maxLength={100} />
          </label>
          {kind === "folder" && (
            <label>
              Parent collection
              <select
                className="input"
                name="parent"
                defaultValue={parent ?? ""}
              >
                <option value="">Workspace root</option>
                <ContainerOptions items={items} />
              </select>
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <Button type="submit" className="primary" disabled={working}>
            {kind === "folder" ? "Create folder" : "Create notebook"}
          </Button>
        </form>
      )}
    </Dialog>
  );
}

function RemoveCollection({
  workspace,
  item,
  onRemove,
}: {
  workspace: WorkspaceId;
  item: Collection | SmartFolder;
  onRemove: () => void;
}) {
  const { act, working, error } = useAction();
  return (
    <Dialog
      title="Delete collection?"
      trigger="Delete collection"
      triggerClassName="secondary"
    >
      {(close) => (
        <div className="organization-form">
          <p>Delete {item.name}?</p>
          {item.kind !== "smart-folder" && (
            <p>Move its notes and subfolders first.</p>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="organization-actions">
            <Button
              className="danger"
              disabled={working}
              onClick={() =>
                void act(async () => {
                  await getLocalNotes().storage.deleteItem(workspace, item);
                  close();
                  onRemove();
                })
              }
            >
              Delete {item.kind === "smart-folder" ? "smart folder" : item.kind}
            </Button>
            <Button onClick={close}>Cancel</Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

const statusChoices = [
  ["pinned", "Pinned"],
  ["favorite", "Favorite"],
  ["archived", "Archived"],
  ["inbox", "In Inbox"],
] as const;
const defaultScopes = [
  ["all", "All notes"],
  ["inbox", "Smart Inbox"],
  ["pinned", "Pinned"],
  ["favorites", "Favorites"],
  ["archive", "Archive"],
  ["revisit", "Revisit"],
] as const;

function SmartFolderForm({
  workspace,
  item,
  onSelect,
}: {
  workspace: WorkspaceId;
  item?: SmartFolder;
  onSelect: (id: string) => void;
}) {
  const { act, working, error } = useAction();
  const initial = item?.filter ?? defaultSmartFilter;
  const title = item ? "Edit smart folder" : "New smart folder";
  function formData(event: FormEvent<HTMLFormElement>, close: () => void) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("name") ?? "").trim();
    const from = String(form.get("from") ?? "") || undefined;
    const through = String(form.get("through") ?? "") || undefined;
    const filter: SmartFilter = {
      tags: parseTags(String(form.get("tags") ?? "")),
      tagMode: form.get("tagMode") === "any" ? "any" : "all",
      dateField: form.get("dateField") === "created" ? "created" : "modified",
      from,
      through,
      statuses: statusChoices
        .filter(([status]) => form.get(status) !== null)
        .map(([status]) => status),
    };
    void act(async () => {
      if (!name) throw new Error("Enter a smart folder name.");
      if (from && through && from > through)
        throw new Error("The end date must follow the start date.");
      const { storage } = getLocalNotes();
      if (item) {
        await storage.writeItem(workspace, { ...item, name, filter });
        onSelect("smart:" + item.id);
      } else {
        const created = await storage.createItem(workspace, {
          kind: "smart-folder",
          name,
          filter,
        });
        onSelect("smart:" + created.id);
      }
      close();
    });
  }
  return (
    <Dialog title={title} trigger={title} triggerClassName="secondary">
      {(close) => (
        <form
          className="organization-form"
          onSubmit={(event) => formData(event, close)}
        >
          <label>
            Smart folder name
            <Input
              name="name"
              required
              maxLength={100}
              defaultValue={item?.name}
            />
          </label>
          <label>
            Filter tags
            <Input
              name="tags"
              placeholder="work, review"
              defaultValue={initial.tags.join(", ")}
            />
          </label>
          <label>
            Tag matching
            <select
              className="input"
              name="tagMode"
              defaultValue={initial.tagMode}
            >
              <option value="all">All tags</option>
              <option value="any">Any tag</option>
            </select>
          </label>
          <label>
            Date field
            <select
              className="input"
              name="dateField"
              defaultValue={initial.dateField}
            >
              <option value="modified">Modification date</option>
              <option value="created">Creation date</option>
            </select>
          </label>
          <div className="organization-date-range">
            <label>
              From date
              <Input name="from" type="date" defaultValue={initial.from} />
            </label>
            <label>
              Through date
              <Input
                name="through"
                type="date"
                defaultValue={initial.through}
              />
            </label>
          </div>
          <fieldset>
            <legend>Required statuses</legend>
            {statusChoices.map(([status, label]) => (
              <label key={status}>
                <input
                  type="checkbox"
                  name={status}
                  defaultChecked={initial.statuses.includes(status)}
                />
                {label}
              </label>
            ))}
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <Button type="submit" className="primary" disabled={working}>
            Save smart folder
          </Button>
        </form>
      )}
    </Dialog>
  );
}

export function CollectionNavigation({
  workspace,
  items,
  smartFolders,
  tags,
  scope,
  onSelect,
}: {
  workspace: WorkspaceId;
  items: readonly Collection[];
  smartFolders: readonly SmartFolder[];
  tags: readonly string[];
  scope: string;
  onSelect: (id: string) => void;
}) {
  const selected = items.find((item) => scope === "container:" + item.id);
  const smart = smartFolders.find((item) => scope === "smart:" + item.id);
  return (
    <div className="collection-navigation" aria-label="Collections">
      <div className="collection-links">
        {defaultScopes.map(([id, title]) => (
          <Button
            key={id}
            aria-pressed={scope === id}
            onClick={() => onSelect(id)}
          >
            {title}
          </Button>
        ))}
        {collectionRows(items).map(({ item, depth }) => (
          <Button
            key={item.id}
            className={"collection-depth-" + Math.min(depth, 5)}
            aria-pressed={selected?.id === item.id}
            onClick={() => onSelect("container:" + item.id)}
          >
            {item.kind === "notebook" ? "Notebook" : "Folder"} · {item.name}
          </Button>
        ))}
        {smartFolders.map((item) => (
          <Button
            key={item.id}
            aria-pressed={smart?.id === item.id}
            onClick={() => onSelect("smart:" + item.id)}
          >
            Smart folder · {item.name}
          </Button>
        ))}
        {tags.map((tag) => (
          <Button
            key={tag}
            aria-pressed={scope === "tag:" + tag}
            onClick={() => onSelect("tag:" + tag)}
          >
            #{tag}
          </Button>
        ))}
      </div>
      <details className="collection-management">
        <summary>Manage collections</summary>
        <div className="organization-actions">
          <CreateCollection
            key={workspace + ":notebook"}
            workspace={workspace}
            kind="notebook"
            items={items}
            onSelect={onSelect}
          />
          <CreateCollection
            key={workspace + ":" + selected?.id}
            workspace={workspace}
            kind="folder"
            items={items}
            parent={selected?.id}
            onSelect={onSelect}
          />
          <SmartFolderForm
            key={workspace}
            workspace={workspace}
            onSelect={onSelect}
          />
          {selected && (
            <Dialog
              key={selected.id + selected.name}
              title="Rename collection"
              trigger="Rename collection"
              triggerClassName="secondary"
            >
              {(close) => (
                <NamedForm
                  label="Collection name"
                  initial={selected.name}
                  submitLabel="Save collection name"
                  onSubmit={async (name) => {
                    if (!name) throw new Error("Enter a name.");
                    await getLocalNotes().storage.writeItem(workspace, {
                      ...selected,
                      name,
                    });
                    close();
                  }}
                />
              )}
            </Dialog>
          )}
          {smart && (
            <SmartFolderForm
              key={smart.id + JSON.stringify(smart.filter)}
              workspace={workspace}
              item={smart}
              onSelect={onSelect}
            />
          )}
          {(selected || smart) && (
            <RemoveCollection
              key={(selected || smart)?.id}
              workspace={workspace}
              item={(selected || smart)!}
              onRemove={() => onSelect("all")}
            />
          )}
        </div>
      </details>
    </div>
  );
}

function MoveForm({
  notes,
  workspaces,
  workspace,
  done,
}: {
  notes: readonly NoteRecord[];
  workspaces: readonly LocalWorkspace[];
  workspace: WorkspaceId;
  done: () => void;
}) {
  const [destination, setDestination] = useState(workspace);
  const [listing, setListing] = useState<{
    workspace: WorkspaceId;
    items: Collection[];
    error?: string;
  }>();
  const { act, working, error } = useAction();
  useEffect(() => {
    let active = true;
    void getLocalNotes()
      .storage.listItems(destination)
      .then(
        (items) => {
          if (active)
            setListing({ workspace: destination, items: collections(items) });
        },
        (error: unknown) => {
          if (active)
            setListing({
              workspace: destination,
              items: [],
              error: organizationError(error),
            });
        },
      );
    return () => {
      active = false;
    };
  }, [destination]);
  const ready = listing?.workspace === destination && !listing.error;
  return (
    <form
      className="organization-form"
      onSubmit={(event) => {
        event.preventDefault();
        const container = String(
          new FormData(event.currentTarget).get("container") ?? "",
        ) as ContainerId;
        void act(async () => {
          await getLocalNotes().storage.moveNotes(
            notes,
            destination,
            container || undefined,
          );
          done();
        });
      }}
    >
      <label>
        Destination workspace
        <select
          className="input"
          value={destination}
          onChange={(event) =>
            setDestination(event.target.value as WorkspaceId)
          }
        >
          <WorkspaceOptions workspaces={workspaces} />
        </select>
      </label>
      <label>
        Destination collection
        <select
          className="input"
          key={destination}
          name="container"
          disabled={!ready}
        >
          <option value="">Workspace root</option>
          <ContainerOptions items={ready ? listing.items : []} />
        </select>
      </label>
      {(error || listing?.error) && (
        <p role="alert">{error || listing?.error}</p>
      )}
      <Button type="submit" className="primary" disabled={!ready || working}>
        Move {notes.length === 1 ? "note" : notes.length + " notes"}
      </Button>
    </form>
  );
}

export function MoveNotes({
  notes,
  workspaces,
  workspace,
  onDone,
}: {
  notes: readonly NoteRecord[];
  workspaces: readonly LocalWorkspace[];
  workspace: WorkspaceId;
  onDone?: () => void;
}) {
  return (
    <Dialog
      title={notes.length === 1 ? "Move note" : "Move selected notes"}
      trigger={notes.length === 1 && !onDone ? "Move note" : "Move selected"}
      triggerClassName="secondary"
    >
      {(close) => (
        <MoveForm
          key={workspace}
          notes={notes}
          workspaces={workspaces}
          workspace={workspace}
          done={() => {
            close();
            onDone?.();
          }}
        />
      )}
    </Dialog>
  );
}

export function ViewPreferences({
  preferences,
  update,
}: {
  preferences: WorkspacePreferences;
  update: (value: Partial<WorkspacePreferences>) => void;
}) {
  return (
    <details className="collection-management">
      <summary>View and sort</summary>
      <div className="organization-form">
        <label>
          Note view
          <select
            className="input"
            value={preferences.view}
            onChange={(event) =>
              update({
                view: event.target.value === "gallery" ? "gallery" : "list",
              })
            }
          >
            <option value="list">List</option>
            <option value="gallery">Gallery</option>
          </select>
        </label>
        <label>
          Sort notes
          <select
            className="input"
            value={preferences.sort}
            onChange={(event) => {
              const value = event.target.value;
              update({
                sort:
                  value === "modified" || value === "title" ? value : "created",
              });
            }}
          >
            <option value="title">Title</option>
            <option value="created">Creation date</option>
            <option value="modified">Modification date</option>
          </select>
        </label>
        <label>
          Sort direction
          <select
            className="input"
            value={preferences.direction}
            onChange={(event) =>
              update({
                direction:
                  event.target.value === "ascending"
                    ? "ascending"
                    : "descending",
              })
            }
          >
            <option value="ascending">Ascending</option>
            <option value="descending">Descending</option>
          </select>
        </label>
        <label className="organization-check">
          <input
            type="checkbox"
            checked={preferences.pinsFirst}
            onChange={(event) => update({ pinsFirst: event.target.checked })}
          />{" "}
          Pinned notes first
        </label>
      </div>
    </details>
  );
}

export function CaptureForm({
  capture,
}: {
  capture: (value: string) => Promise<void>;
}) {
  const { act, working, error } = useAction();
  return (
    <form
      className="organization-form inbox-capture"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const text = String(new FormData(form).get("capture") ?? "").trim();
        if (!text) return;
        void act(async () => {
          await capture(text);
          form.reset();
        });
      }}
    >
      <label>
        Capture a thought, link or idea
        <textarea name="capture" rows={3} required />
      </label>
      {error && <p role="alert">{error}</p>}
      <Button type="submit" className="primary" disabled={working}>
        Save to Inbox
      </Button>
    </form>
  );
}

export function NewFromTemplate({
  templates,
  workspace,
  create,
}: {
  templates: readonly SavedTemplate[];
  workspace: WorkspaceId;
  create: (template: BuiltInTemplate | SavedTemplate) => Promise<void>;
}) {
  const { act, working, error } = useAction();
  const [selection, setSelection] = useState("blank");
  const template = templates.find((item) => item.id === selection);
  return (
    <Dialog
      title="New from template"
      trigger="New from template"
      triggerClassName="secondary"
    >
      {(close) => (
        <form
          className="organization-form"
          onSubmit={(event) => {
            event.preventDefault();
            const preset = Object.hasOwn(builtInTemplates, selection)
              ? (selection as BuiltInTemplate)
              : "blank";
            void act(async () => {
              await create(template ?? preset);
              close();
            });
          }}
        >
          <label>
            Note template
            <select
              className="input"
              value={selection}
              onChange={(event) => setSelection(event.target.value)}
            >
              <optgroup label="Built-in templates">
                {Object.entries(builtInTemplates).map(([id, preset]) => (
                  <option value={id} key={id}>
                    {preset.label}
                  </option>
                ))}
              </optgroup>
              {templates.length > 0 && (
                <optgroup label="Saved templates">
                  {templates.map((item) => (
                    <option value={item.id} key={item.id}>
                      {item.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="organization-actions">
            <Button type="submit" className="primary" disabled={working}>
              Create from template
            </Button>
            {template && (
              <Button
                disabled={working}
                onClick={() =>
                  void act(async () => {
                    await getLocalNotes().storage.deleteItem(
                      workspace,
                      template,
                    );
                    setSelection("blank");
                  })
                }
              >
                Remove saved template
              </Button>
            )}
          </div>
        </form>
      )}
    </Dialog>
  );
}

function RevisitForm({ note }: { note: NoteRecord }) {
  const { act, working, error } = useAction();
  const reminder = note.revisitAt ? new Date(note.revisitAt) : undefined;
  const local = reminder
    ? localDay(reminder) +
      "T" +
      [reminder.getHours(), reminder.getMinutes()]
        .map((item) => String(item).padStart(2, "0"))
        .join(":")
    : "";
  return (
    <form
      className="organization-form"
      onSubmit={(event) => {
        event.preventDefault();
        const value = String(
          new FormData(event.currentTarget).get("revisit") ?? "",
        );
        const date = new Date(value).getTime();
        if (Number.isFinite(date))
          void act(() =>
            getLocalNotes().storage.updateNoteOrganization(note, {
              revisitAt: date,
            }),
          );
      }}
    >
      <label>
        Revisit date and time
        <Input
          name="revisit"
          type="datetime-local"
          key={local}
          defaultValue={local}
          required
        />
      </label>
      <div className="organization-actions">
        <Button className="secondary" type="submit" disabled={working}>
          Set revisit reminder
        </Button>
        {reminder && (
          <Button
            className="secondary"
            disabled={working}
            onClick={() =>
              void act(() =>
                getLocalNotes().storage.updateNoteOrganization(note, {
                  revisitAt: null,
                }),
              )
            }
          >
            Clear reminder
          </Button>
        )}
      </div>
      {reminder && (
        <p>
          {reminder.getTime() <= Date.now()
            ? "Revisit due"
            : "Revisit planned for " + reminder.toLocaleString()}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

export function OrganizeNote({
  note,
  session,
  summary,
  workspaces,
  workspace,
  backlinks,
  related,
  openNote,
}: {
  note: NoteRecord;
  session: NoteSession;
  summary?: NoteSummary;
  workspaces: readonly LocalWorkspace[];
  workspace: WorkspaceId;
  backlinks: readonly NoteLinkTarget[];
  related: readonly NoteLinkTarget[];
  openNote: (note: NoteRecord) => void;
}) {
  const { act, working, error } = useAction();
  const storage = getLocalNotes().storage;
  const tags = (note.tags ?? []).join(", ");
  return (
    <>
      {note.trashedAt === undefined && (
        <details className="collection-management">
          <summary>Organize note</summary>
          <div className="organization-form">
            <div className="organization-actions">
              <Button
                className="secondary"
                aria-pressed={Boolean(note.pinned)}
                disabled={working}
                onClick={() =>
                  void act(() =>
                    storage.updateNoteOrganization(note, {
                      pinned: !note.pinned,
                    }),
                  )
                }
              >
                Pin note
              </Button>
              <Button
                className="secondary"
                aria-pressed={Boolean(note.favorite)}
                disabled={working}
                onClick={() =>
                  void act(() =>
                    storage.updateNoteOrganization(note, {
                      favorite: !note.favorite,
                    }),
                  )
                }
              >
                Favorite
              </Button>
              <Button
                className="secondary"
                disabled={working}
                onClick={() =>
                  void act(() =>
                    storage.updateNoteOrganization(note, {
                      archived: !note.archived,
                    }),
                  )
                }
              >
                {note.archived ? "Unarchive note" : "Archive note"}
              </Button>
              {note.inbox && (
                <Button
                  className="secondary"
                  disabled={working}
                  onClick={() =>
                    void act(() =>
                      storage.updateNoteOrganization(note, { inbox: false }),
                    )
                  }
                >
                  Mark organized
                </Button>
              )}
            </div>
            <form
              key={tags}
              className="organization-form"
              onSubmit={(event) => {
                event.preventDefault();
                const tags = parseTags(
                  String(new FormData(event.currentTarget).get("tags") ?? ""),
                );
                void act(() => storage.updateNoteOrganization(note, { tags }));
              }}
            >
              <label>
                Note tags
                <Input
                  defaultValue={tags}
                  name="tags"
                  placeholder="work, research"
                />
              </label>
              <Button className="secondary" disabled={working} type="submit">
                Save tags
              </Button>
            </form>
            <RevisitForm note={note} />
            {summary?.hashtags.length ? (
              <p>
                Hashtags {summary.hashtags.map((tag) => "#" + tag).join(" ")}
              </p>
            ) : null}
            {error && <p role="alert">{error}</p>}
            <div className="organization-actions">
              <MoveNotes
                notes={[note]}
                workspaces={workspaces}
                workspace={workspace}
              />
              <Button
                className="secondary"
                disabled={working}
                onClick={() =>
                  void act(async () =>
                    openNote(await getLocalNotes().duplicate(note)),
                  )
                }
              >
                Duplicate note
              </Button>
              <Dialog
                title="Save as template"
                trigger="Save as template"
                triggerClassName="secondary"
              >
                {(close) => (
                  <NamedForm
                    label="Template name"
                    submitLabel="Save template"
                    onSubmit={async (name) => {
                      if (!name) throw new Error("Enter a template name.");
                      await storage.createItem(workspace, {
                        kind: "template",
                        name,
                        document: Y.encodeStateAsUpdate(session.doc),
                      });
                      close();
                    }}
                  />
                )}
              </Dialog>
            </div>
          </div>
        </details>
      )}
      {backlinks.length > 0 && (
        <section className="note-backlinks" aria-label="Backlinks">
          <h3>Backlinks</h3>
          <ul>
            {backlinks.map(({ id, title }) => (
              <li key={id}>
                <Link to={noteHref(id)}>{title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {related.length > 0 && (
        <section className="note-backlinks" aria-label="Related notes">
          <h3>Related notes</h3>
          <ul>
            {related.map(({ id, title }) => (
              <li key={id}>
                <Link to={noteHref(id)}>{title}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export function NoteTags({
  note,
  summary,
}: {
  note: NoteRecord;
  summary?: NoteSummary;
}) {
  const tags = noteTags(note, summary);
  return tags.length ? (
    <span className="note-card-tags">
      {tags.slice(0, 4).map((tag) => (
        <span key={tag}>#{tag}</span>
      ))}
    </span>
  ) : null;
}
