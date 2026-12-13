import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { Plus } from "lucide-react";
import type {
  LocalWorkspace,
  NoteId,
  NoteRecord,
  WorkspaceId,
  WorkspaceItem,
  WorkspacePreferences,
} from "../../domain/workspace";
import { Button } from "../../ui/Primitives";
import { getLocalNotes, storageMessage, type NoteSession } from "./localNotes";

import { NoteEditor } from "./NoteEditor";
import { RecoverySettings } from "./RecoverySettings";
import { NoteImport } from "./NotePortabilityControls";
import { WorkspaceBackup } from "./WorkspaceBackup";

import {
  CaptureForm,
  CollectionNavigation,
  MoveNotes,
  NewFromTemplate,
  NoteTags,
  OrganizeNote,
  organizationError,
  ViewPreferences,
  WorkspaceChooser,
} from "./OrganizationControls";
import {
  collections,
  defaultWorkspacePreferences,
  emptySummary,
  matchesSmartFolder,
  searchableCollections,
  isWorkspaceSearchable,
  isNoteVisible,
  noteTags,
  noteWorkspace,
  preferredWorkspace,
  rememberWorkspace,
  sortNotes,
  type BuiltInTemplate,
  type Collection,
  type NoteLinkTarget,
  type NoteSummary,
  type SavedTemplate,
  type SmartFolder,
} from "./organization";

type Library = {
  personal: LocalWorkspace;
  workspaces: readonly LocalWorkspace[];
  notes: readonly NoteRecord[];
};

const noNotes: readonly NoteRecord[] = [];
const noItems: readonly WorkspaceItem[] = [];

function useNoteSummaries(notes: readonly NoteRecord[]) {
  const keys = JSON.stringify(
    notes.map(({ workspaceId, noteId, createdAt }) => ({
      workspaceId,
      noteId,
      createdAt,
    })),
  );
  const [summaries, setSummaries] = useState<ReadonlyMap<NoteId, NoteSummary>>(
    () => new Map(),
  );
  useEffect(() => {
    const refs = JSON.parse(keys) as NoteRecord[];
    const listeners: (() => void)[] = [];
    const changed = new Map<NoteId, NoteSummary>();
    let active = true;
    let frame: number | undefined;
    function publish() {
      frame = undefined;
      if (!active || !changed.size) return;
      const snapshot = Array.from(changed);
      changed.clear();
      setSummaries((current) => {
        if (snapshot.every(([id, item]) => current.get(id) === item))
          return current;
        return new Map([...current, ...snapshot]);
      });
    }
    refs.forEach((ref) => {
      void getLocalNotes()
        .open(ref)
        .then(
          (session) => {
            if (!active) return;
            const update = () => {
              changed.set(ref.noteId, session.getSummary());
              frame ??= window.requestAnimationFrame(publish);
            };
            update();
            listeners.push(session.subscribe(update));
          },
          () => undefined,
        );
    });
    return () => {
      active = false;
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      listeners.forEach((unsubscribe) => unsubscribe());
    };
  }, [keys]);
  return summaries;
}

function useLibrary(attempt: number) {
  const [library, setLibrary] = useState<Library>();
  const [error, setError] = useState("");
  useEffect(() => {
    const { storage } = getLocalNotes();
    let active = true;
    let generation = 0;
    let timer: number | undefined;
    let access:
      Map<WorkspaceId, ReturnType<typeof searchableCollections>> | undefined;
    async function read() {
      const reading = ++generation;
      try {
        const personal = await storage.openPersonalWorkspace();
        const [workspaces, notes] = await Promise.all([
          storage.listWorkspaces(),
          storage.listAllNotes(),
        ]);
        if (!active || reading !== generation) return;
        const visibleWorkspaces = workspaces.filter(isWorkspaceSearchable);
        if (!access) {
          const rules = await Promise.all(
            visibleWorkspaces.map(
              async ({ id }) =>
                [
                  id,
                  searchableCollections(
                    collections(await storage.listItems(id)),
                  ),
                ] as const,
            ),
          );
          if (!active || reading !== generation) return;
          access = new Map(rules);
        }
        const visibleNotes = notes.filter((note) => {
          const allowed = access?.get(noteWorkspace(note));
          return allowed ? isNoteVisible(note, allowed) : false;
        });
        setLibrary({
          personal,
          workspaces: visibleWorkspaces,
          notes: visibleNotes,
        });
        setError("");
      } catch (error) {
        if (active && reading === generation)
          setError(organizationError(error));
      }
    }
    void read();
    const unsubscribe = storage.subscribe((change) => {
      if (change === "history" || change === "timing") return;
      window.clearTimeout(timer);
      if (change === "organization") access = undefined;
      if (change === "updates")
        timer = window.setTimeout(() => void read(), 150);
      else void read();
    });
    const recheck = () => {
      access = undefined;
      void read();
    };
    window.addEventListener("focus", recheck);
    const check = window.setInterval(() => {
      if (document.visibilityState === "visible") void read();
    }, 4000);
    return () => {
      active = false;
      unsubscribe();
      window.clearTimeout(timer);
      window.clearInterval(check);
      window.removeEventListener("focus", recheck);
    };
  }, [attempt]);
  return { library, error };
}

function useWorkspaceItems(workspace?: WorkspaceId) {
  const [data, setData] = useState<{
    workspace: WorkspaceId;
    items: readonly WorkspaceItem[];
    error?: string;
  }>();
  useEffect(() => {
    if (!workspace) return;
    const { storage } = getLocalNotes();
    let active = true;
    let sequence = 0;
    function read() {
      const current = ++sequence;
      void storage.listItems(workspace!).then(
        (items) => {
          if (active && current === sequence)
            setData({ workspace: workspace!, items });
        },
        (error: unknown) => {
          if (active && current === sequence)
            setData({
              workspace: workspace!,
              items: [],
              error: organizationError(error),
            });
        },
      );
    }
    read();
    const unsubscribe = storage.subscribe((change) => {
      if (change === "organization") read();
    });
    window.addEventListener("focus", read);
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("focus", read);
    };
  }, [workspace]);
  return data?.workspace === workspace ? data : undefined;
}

function useNote(ref: NoteRecord) {
  const [result, setResult] = useState<{
    session?: NoteSession;
    error?: string;
  }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void getLocalNotes()
      .open(ref)
      .then(
        (session) => {
          if (active) setResult({ session });
        },
        (error: unknown) => {
          if (active) setResult({ error: storageMessage(error) });
        },
      );
    return () => {
      active = false;
    };
  }, [ref, attempt]);
  return {
    ...result,
    retry: () => {
      setResult({});
      setAttempt((value) => value + 1);
    },
  };
}

function StorageProtection() {
  const [message, setMessage] = useState("");
  const [requesting, setRequesting] = useState(false);
  async function requestProtection() {
    setRequesting(true);
    try {
      if (!navigator.storage?.persist) {
        setMessage("This browser does not offer persistent storage.");
      } else {
        setMessage(
          (await navigator.storage.persist())
            ? "Persistent storage granted by this browser."
            : "The browser kept its default storage policy.",
        );
      }
    } catch {
      setMessage("The browser could not confirm persistent storage.");
    } finally {
      setRequesting(false);
    }
  }
  return (
    <div className="storage-protection">
      <Button
        className="secondary"
        disabled={requesting}
        onClick={() => void requestProtection()}
      >
        Request persistent storage
      </Button>
      <p>
        Browser storage can be cleared. Keep a separate copy of important notes.
      </p>
      {message && <p role="status">{message}</p>}
    </div>
  );
}

function OpenNote({
  note,
  noteSize,
  focusTitle,
  split,
  workspaces,
  allNotes,
  summaries,
  openNote,
}: {
  note: NoteRecord;
  noteSize: number;
  focusTitle: boolean;
  split: boolean;
  workspaces: readonly LocalWorkspace[];
  allNotes: readonly NoteRecord[];
  summaries: ReadonlyMap<NoteId, NoteSummary>;
  openNote: (note: NoteRecord) => void;
}) {
  const { session, error, retry } = useNote(note);
  if (session) {
    const targets = allNotes
      .filter(
        (item) => item.noteId !== note.noteId && item.trashedAt === undefined,
      )
      .map((item) => ({
        id: item.noteId,
        workspace: noteWorkspace(item),
        title: summaries.get(item.noteId)?.title ?? "Untitled note",
      }));
    const backlinks: NoteLinkTarget[] = targets.filter(({ id }) =>
      summaries.get(id)?.links.includes(note.noteId),
    );
    const outgoing = summaries.get(note.noteId)?.links ?? [];
    const currentTags = new Set(noteTags(note, summaries.get(note.noteId)));
    const related = targets
      .filter(({ id }) => {
        if (backlinks.some((item) => item.id === id)) return false;
        if (outgoing.includes(id)) return true;
        const candidate = allNotes.find((item) => item.noteId === id);
        return Boolean(
          candidate &&
          noteWorkspace(candidate) === noteWorkspace(note) &&
          noteTags(candidate, summaries.get(id)).some((tag) =>
            currentTags.has(tag),
          ),
        );
      })
      .slice(0, 12);
    return (
      <NoteEditor
        note={note}
        session={session}
        noteSize={noteSize}
        focusTitle={focusTitle}
        split={split}
        linkTargets={targets}
        organization={
          <>
            {note.trashedAt === undefined && (
              <Link
                className="action secondary"
                to={"/graph?note=" + encodeURIComponent(note.noteId)}
              >
                View local graph
              </Link>
            )}
            <OrganizeNote
              note={note}
              session={session}
              summary={summaries.get(note.noteId)}
              workspaces={workspaces}
              workspace={noteWorkspace(note)}
              backlinks={backlinks}
              related={related}
              openNote={openNote}
            />
          </>
        }
      />
    );
  }
  if (error)
    return (
      <div className="card">
        <p role="alert">{error}</p>
        <Button onClick={retry}>Retry opening note</Button>
      </div>
    );
  return <p role="status">Opening note…</p>;
}

function containerIds(items: readonly Collection[], id: string) {
  const included = new Set<string>([id]);
  let size = 0;
  while (included.size !== size) {
    size = included.size;
    for (const item of items)
      if (
        item.kind === "folder" &&
        item.parentId &&
        included.has(item.parentId)
      )
        included.add(item.id);
  }
  return included;
}

function noteMatches(
  note: NoteRecord,
  scope: string,
  smart: SmartFolder | undefined,
  descendants: Set<string> | undefined,
  summary?: NoteSummary,
) {
  if (note.trashedAt !== undefined) return false;
  if (smart) return matchesSmartFolder(note, smart.filter, summary);
  if (scope === "archive") return Boolean(note.archived);
  if (note.archived) return false;
  if (descendants)
    return Boolean(note.containerId && descendants.has(note.containerId));
  if (scope === "inbox") return Boolean(note.inbox);
  if (scope === "revisit") return Boolean(note.revisitAt);
  if (scope === "pinned") return Boolean(note.pinned);
  if (scope === "favorites") return Boolean(note.favorite);
  if (scope.startsWith("tag:"))
    return noteTags(note, summary).includes(scope.slice(4));
  return true;
}

export function NotesPage({ noteSize }: { noteSize: number }) {
  const [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [preferenceError, setPreferenceError] = useState("");
  const [prefDraft, setPrefDraft] = useState<{
    workspace: WorkspaceId;
    updates: Partial<WorkspacePreferences>;
  }>();
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<NoteId>>(new Set());
  const [params, setParams] = useSearchParams();
  const selectedId = params.get("note");
  const requestedWorkspace = params.get("workspace");
  const secondId = params.get("split");
  const scope = params.get("collection") ?? "all";
  const focusTitle = useLocation().state?.focusTitle === true;
  const { library, error: readError } = useLibrary(attempt);
  const allNotes = library?.notes ?? noNotes;
  const note = allNotes.find(({ noteId }) => noteId === selectedId);
  const workspaceId = note
    ? noteWorkspace(note)
    : (requestedWorkspace ?? preferredWorkspace());
  const workspace =
    library?.workspaces.find(({ id }) => id === workspaceId) ??
    library?.personal;
  const inventory = useWorkspaceItems(workspace?.id);
  const items = inventory?.items ?? noItems;
  const summaries = useNoteSummaries(allNotes);
  useEffect(() => {
    if (workspace) rememberWorkspace(workspace.id);
  }, [workspace]);

  const workspaceNotes = allNotes.filter(
    (item) => noteWorkspace(item) === workspace?.id,
  );
  const trash = workspaceNotes
    .filter(({ trashedAt }) => trashedAt !== undefined)
    .sort(
      (a, b) => b.trashedAt! - a.trashedAt! || a.noteId.localeCompare(b.noteId),
    );
  const collectionItems = collections(items);
  const smartFolders = items.filter(
    (item): item is SmartFolder => item.kind === "smart-folder",
  );
  const templates = items.filter(
    (item): item is SavedTemplate => item.kind === "template",
  );
  const smart = smartFolders.find((item) => scope === "smart:" + item.id);
  const currentContainer = collectionItems.find(
    (item) => scope === "container:" + item.id,
  )?.id;
  const descendants = currentContainer
    ? containerIds(collectionItems, currentContainer)
    : undefined;
  const pendingPreferences =
    prefDraft?.workspace === workspace?.id ? prefDraft?.updates : undefined;
  const preferences = {
    ...defaultWorkspacePreferences,
    ...workspace?.preferences,
    ...pendingPreferences,
  };
  useEffect(() => {
    if (
      pendingPreferences &&
      Object.entries(pendingPreferences).every(
        ([key, value]) =>
          workspace?.preferences?.[key as keyof WorkspacePreferences] === value,
      )
    ) {
      setPrefDraft(undefined);
    }
  }, [pendingPreferences, workspace]);
  const visible = sortNotes(
    workspaceNotes.filter((item) =>
      noteMatches(item, scope, smart, descendants, summaries.get(item.noteId)),
    ),
    preferences,
    summaries,
  );
  const selectedNotes = visible.filter((item) => selected.has(item.noteId));
  const tags = [
    ...new Set(
      workspaceNotes
        .filter((item) => item.trashedAt === undefined && !item.archived)
        .flatMap((item) => noteTags(item, summaries.get(item.noteId))),
    ),
  ].sort();
  const second =
    note &&
    workspaceNotes.find(
      (item) =>
        item.trashedAt === undefined &&
        !item.archived &&
        item.noteId === secondId &&
        item.noteId !== note.noteId,
    );

  function selectWorkspace(id: WorkspaceId) {
    setSelected(new Set());
    setSelecting(false);
    rememberWorkspace(id);
    setParams({ workspace: id });
  }

  function selectScope(value: string) {
    setSelected(new Set());
    setSelecting(false);
    const next = new URLSearchParams();
    if (workspace) next.set("workspace", workspace.id);
    if (value !== "all") next.set("collection", value);
    setParams(next);
  }

  function openNote(item: NoteRecord, focus = false) {
    const next = new URLSearchParams(params);
    if (workspace?.id && noteWorkspace(item) !== workspace.id) {
      next.delete("collection");
      next.delete("split");
      next.set("workspace", noteWorkspace(item));
    }
    next.set("note", item.noteId);
    if (next.get("split") === item.noteId) next.delete("split");
    setParams(next, { state: { focusTitle: focus } });
  }

  function noteUrl(item: NoteRecord) {
    const next = new URLSearchParams(params);
    next.set("note", item.noteId);
    if (next.get("split") === item.noteId) next.delete("split");
    return "?" + next.toString();
  }

  function create(template?: BuiltInTemplate | SavedTemplate) {
    if (!workspace) return Promise.resolve();
    const custom = typeof template === "object" ? template : undefined;
    return getLocalNotes()
      .create(workspace.id, {
        organization: {
          containerId: currentContainer,
          inbox: scope === "inbox",
        },
        template:
          custom?.document ??
          (typeof template === "string" ? template : "blank"),
        title: custom?.name,
      })
      .then((result) => openNote(result, true));
  }

  async function submit(work: () => Promise<void>) {
    if (!workspace || creating) return;
    setCreating(true);
    setCreateError("");
    try {
      await work();
    } catch (error) {
      setCreateError(organizationError(error));
    } finally {
      setCreating(false);
    }
  }

  function toggleSelection(id: NoteId) {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function updatePreferences(changes: Partial<WorkspacePreferences>) {
    if (!workspace) return;
    setPreferenceError("");
    setPrefDraft((current) => ({
      workspace: workspace.id,
      updates: {
        ...(current?.workspace === workspace.id ? current.updates : {}),
        ...changes,
      },
    }));
    void getLocalNotes()
      .storage.updateWorkspace(workspace.id, { preferences: changes })
      .catch((error: unknown) => {
        setPrefDraft(undefined);
        setPreferenceError(organizationError(error));
      });
  }

  function pane(item: NoteRecord, primary: boolean) {
    return (
      <div
        data-note-scroll
        className="note-pane"
        role={second ? "region" : undefined}
        aria-label={
          second ? (primary ? "Primary note" : "Second note") : undefined
        }
      >
        <OpenNote
          key={item.noteId}
          note={item}
          noteSize={noteSize}
          focusTitle={primary && focusTitle}
          split={Boolean(second)}
          workspaces={library?.workspaces ?? []}
          allNotes={allNotes}
          summaries={summaries}
          openNote={openNote}
        />
      </div>
    );
  }

  return (
    <>
      <header className="page-heading local-notes-heading">
        <div>
          <h1>Local notes</h1>
          <p>Write and organize notes on this device.</p>
        </div>
        <div className="notes-heading-actions">
          {workspace && (
            <NoteImport
              key={workspace.id}
              workspace={workspace.id}
              onImport={openNote}
            />
          )}
          {workspace && (
            <>
              <Button
                className="secondary"
                disabled={creating}
                onClick={() =>
                  void submit(async () =>
                    openNote(await getLocalNotes().today(workspace.id)),
                  )
                }
              >
                Today’s note
              </Button>
              <NewFromTemplate
                key={workspace.id}
                templates={templates}
                workspace={workspace.id}
                create={create}
              />
            </>
          )}
          {note &&
            workspaceNotes.some(
              (item) =>
                item.noteId !== note.noteId &&
                item.trashedAt === undefined &&
                !item.archived,
            ) && (
              <label className="note-split-select">
                <span>Split view</span>
                <select
                  className="input"
                  value={second?.noteId ?? ""}
                  onChange={(event) => {
                    const next = new URLSearchParams(params);
                    if (event.target.value)
                      next.set("split", event.target.value);
                    else next.delete("split");
                    setParams(next);
                  }}
                >
                  <option value="">Single note</option>
                  {workspaceNotes
                    .filter(
                      (item) =>
                        item.noteId !== note.noteId &&
                        item.trashedAt === undefined &&
                        !item.archived,
                    )
                    .map((item) => (
                      <option key={item.noteId} value={item.noteId}>
                        {summaries.get(item.noteId)?.title ?? "Untitled note"}
                      </option>
                    ))}
                </select>
              </label>
            )}
          <Button
            className="primary"
            disabled={!workspace || creating}
            onClick={() => void submit(() => create())}
          >
            <Plus size={18} aria-hidden="true" /> New note
          </Button>
        </div>
      </header>
      {readError && (
        <div className="card">
          <p role="alert">{readError}</p>
          <Button onClick={() => setAttempt((value) => value + 1)}>
            Retry opening workspace
          </Button>
        </div>
      )}
      {(createError || inventory?.error) && (
        <p role="alert">{createError || inventory?.error}</p>
      )}
      {library && workspace ? (
        <div className="local-notes-layout" data-split={Boolean(second)}>
          <section className="local-notes-list card" aria-label="Notes">
            <WorkspaceChooser
              workspaces={library.workspaces}
              workspace={workspace}
              onSelect={selectWorkspace}
            />
            <CollectionNavigation
              workspace={workspace.id}
              items={collectionItems}
              smartFolders={smartFolders}
              tags={tags}
              scope={scope}
              onSelect={selectScope}
            />
            <h2>
              {smart?.name ??
                collectionItems.find((item) => item.id === currentContainer)
                  ?.name ??
                "Your notes"}
            </h2>
            {scope === "inbox" && (
              <CaptureForm
                capture={async (text) => {
                  await getLocalNotes().capture(workspace.id, text);
                }}
              />
            )}
            <ViewPreferences
              preferences={preferences}
              update={updatePreferences}
            />
            {preferenceError && <p role="alert">{preferenceError}</p>}
            {visible.length > 0 ? (
              <>
                <div className="organization-actions">
                  <Button
                    className="secondary"
                    aria-pressed={selecting}
                    onClick={() => {
                      setSelecting(!selecting);
                      if (selecting) setSelected(new Set());
                    }}
                  >
                    {selecting ? "Done selecting" : "Select notes"}
                  </Button>
                  {selecting && (
                    <Button
                      className="secondary"
                      onClick={() =>
                        setSelected(
                          selectedNotes.length === visible.length
                            ? new Set()
                            : new Set(visible.map(({ noteId }) => noteId)),
                        )
                      }
                    >
                      {selectedNotes.length === visible.length
                        ? "Clear selected notes"
                        : "Select all visible"}
                    </Button>
                  )}
                  {selecting && selectedNotes.length > 0 && (
                    <MoveNotes
                      notes={selectedNotes}
                      workspaces={library.workspaces}
                      workspace={workspace.id}
                      onDone={() => {
                        setSelected(new Set());
                        setSelecting(false);
                      }}
                    />
                  )}
                </div>
                <ul
                  className="organized-notes"
                  data-note-view={preferences.view}
                >
                  {visible.map((item) => {
                    const summary = summaries.get(item.noteId) ?? emptySummary;
                    return (
                      <li key={item.noteId}>
                        {selecting && (
                          <input
                            type="checkbox"
                            aria-label={"Select " + summary.title}
                            checked={selected.has(item.noteId)}
                            onChange={() => toggleSelection(item.noteId)}
                          />
                        )}
                        <Link
                          to={noteUrl(item)}
                          aria-label={summary.title}
                          aria-current={
                            item.noteId === selectedId ? "page" : undefined
                          }
                        >
                          <span className="note-card-title">
                            {summary.title}
                          </span>
                          {item.pinned && (
                            <span
                              className="note-card-status"
                              aria-hidden="true"
                            >
                              Pinned
                            </span>
                          )}
                          {item.favorite && (
                            <span
                              className="note-card-status"
                              aria-hidden="true"
                            >
                              ★
                            </span>
                          )}
                          {preferences.view === "gallery" &&
                            summary.excerpt && (
                              <span className="note-card-excerpt">
                                {summary.excerpt}
                              </span>
                            )}
                          <NoteTags note={item} summary={summary} />
                          {item.revisitAt && (
                            <span className="note-card-status">
                              {item.revisitAt <= Date.now()
                                ? "Revisit due"
                                : "Revisit " +
                                  new Date(item.revisitAt).toLocaleDateString()}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p>No notes yet.</p>
            )}
            {trash.length > 0 && (
              <details className="note-trash">
                <summary>Trash ({trash.length})</summary>
                <p>Recently deleted notes</p>
                <ul>
                  {trash.map((item) => (
                    <li key={item.noteId}>
                      <Link to={noteUrl(item)}>
                        {summaries.get(item.noteId)?.title ?? "Untitled note"}
                        <time
                          dateTime={new Date(item.trashedAt!).toISOString()}
                        >
                          {new Date(item.trashedAt!).toLocaleString()}
                        </time>
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {workspace && (
              <RecoverySettings key={workspace.id} workspace={workspace} />
            )}
            <WorkspaceBackup />
            <StorageProtection />
          </section>
          {note ? (
            <div className="note-panes">
              {pane(note, true)}
              {second && pane(second, false)}
            </div>
          ) : (
            <section className="card">
              <h2>{selectedId ? "Note unavailable" : "Ready to write?"}</h2>
              <p>
                {selectedId
                  ? "Choose a note from this workspace."
                  : "Open an existing note or create a new one."}
              </p>
            </section>
          )}
        </div>
      ) : (
        !readError && <p role="status">Opening local workspace…</p>
      )}
    </>
  );
}
