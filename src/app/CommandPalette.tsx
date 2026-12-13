import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import type {
  LocalWorkspace,
  WorkspaceId,
  WorkspaceSearchResult,
} from "../domain/workspace";
import { Button, Input } from "../ui/Primitives";
import { capabilities, student } from "./capabilities";
import {
  isWorkspaceSearchable,
  noteWorkspace,
  preferredWorkspace,
} from "../features/local-notes/organization";

type Entry = {
  id: string;
  title: string;
  detail?: string;
  href?: string;
  action?: "new" | "inbox";
};

const actions: Entry[] = [
  { id: "new", title: "Create note", action: "new" },
  { id: "inbox", title: "Open Smart Inbox", action: "inbox" },
  ...capabilities.map((item) => ({
    id: "page-" + item.id,
    title: item.navLabel,
    href: item.path,
  })),
];

export function CommandPalette({
  studentMode = false,
}: {
  studentMode?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<WorkspaceId>();
  const [workspaces, setWorkspaces] = useState<LocalWorkspace[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<readonly WorkspaceSearchResult[]>([]);
  const [index, setIndex] = useState(0);
  const [pending, setPending] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [rebuilt, setRebuilt] = useState(0);

  const show = useCallback(() => {
    if (dialog.current?.open || document.querySelector("dialog[open]")) return;
    setQuery("");
    setResults([]);
    setIndex(0);
    setError("");
    setRebuilt(0);
    setScope(undefined);
    setOpen(true);
    dialog.current?.showModal();
    input.current?.focus();
  }, []);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.altKey ||
        event.shiftKey
      )
        return;
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !document.querySelector("dialog[open]")
      ) {
        event.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [show]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    const params = new URLSearchParams(search);
    const load = async () => {
      const { getLocalNotes } =
        await import("../features/local-notes/localNotes");
      const { storage } = getLocalNotes();
      const personal = await storage.openPersonalWorkspace();
      const [workspaces, records] = await Promise.all([
        storage.listWorkspaces(),
        params.get("note") ? storage.listAllNotes() : Promise.resolve([]),
      ]);
      if (!live) return;
      const note = records.find(({ noteId }) => noteId === params.get("note"));
      const requested = note
        ? noteWorkspace(note)
        : (params.get("workspace") ?? preferredWorkspace() ?? personal.id);
      const allowed = workspaces.filter(isWorkspaceSearchable);
      setWorkspaces(allowed);
      setScope(
        allowed.find(({ id }) => id === requested)?.id ??
          (params.has("workspace") || note ? undefined : allowed[0]?.id),
      );
    };
    void load().catch(() => {
      if (live) setError("The local workspace could not be opened.");
    });
    return () => {
      live = false;
    };
  }, [open, search]);

  useEffect(() => {
    if (!open || !scope || !query.trim()) return;
    const workspace = scope;
    let live = true;
    let unsubscribe: (() => void) | undefined;
    let timer: number | undefined;
    let sequence = 0;
    setPending(true);
    setResults([]);
    void import("../features/local-notes/workspaceSearch").then(
      ({ getWorkspaceSearch }) => {
        if (!live) return;
        const search = getWorkspaceSearch();
        function schedule() {
          const request = ++sequence;
          setPending(true);
          setResults([]);
          window.clearTimeout(timer);
          timer = window.setTimeout(() => {
            void search.query(workspace, query).then(
              (found) => {
                if (live && request === sequence) {
                  setResults(found);
                  setError("");
                  setPending(false);
                }
              },
              () => {
                if (live && request === sequence) {
                  setError("Local search could not read this workspace.");
                  setPending(false);
                }
              },
            );
          }, 45);
        }
        schedule();
        unsubscribe = search.subscribe(schedule);
      },
      () => {
        if (live) {
          setError("Local search could not start.");
          setPending(false);
        }
      },
    );
    return () => {
      live = false;
      unsubscribe?.();
      window.clearTimeout(timer);
    };
  }, [open, query, scope, rebuilt]);

  const needle = query.toLowerCase().trim();
  const entries: Entry[] = [
    ...(studentMode
      ? [
          ...actions,
          { id: "page-student", title: student.title, href: student.path },
        ]
      : actions
    ).filter((item) => !needle || item.title.toLowerCase().includes(needle)),
    ...(needle && scope
      ? results.map((item) => ({
          id: "search-" + item.id,
          title: item.title,
          detail: item.excerpt || item.kind,
          href: item.href,
        }))
      : []),
  ];
  const current = Math.min(index, Math.max(0, entries.length - 1));

  useEffect(() => {
    if (open)
      document
        .getElementById(listId + "-" + current)
        ?.scrollIntoView({ block: "nearest" });
  }, [current, listId, open]);

  async function choose(entry: Entry) {
    if (running) return;
    if (entry.href) {
      dialog.current?.close();
      void navigate(entry.href);
      return;
    }
    if (!scope) return;
    if (entry.action === "inbox") {
      dialog.current?.close();
      void navigate(
        "/notes?" +
          new URLSearchParams({ workspace: scope, collection: "inbox" }),
      );
      return;
    }
    setRunning(true);
    try {
      const { getLocalNotes } =
        await import("../features/local-notes/localNotes");
      const note = await getLocalNotes().create(scope);
      dialog.current?.close();
      void navigate("/notes?note=" + note.noteId, {
        state: { focusTitle: true },
      });
    } catch {
      setError("The local note could not be created.");
    } finally {
      setRunning(false);
    }
  }

  async function rebuild() {
    if (!scope || running) return;
    setRunning(true);
    setError("");
    try {
      const { getWorkspaceSearch } =
        await import("../features/local-notes/workspaceSearch");
      await getWorkspaceSearch().rebuild(scope);
      setRebuilt((value) => value + 1);
    } catch {
      setError("The local index could not be rebuilt.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <Button
        className="icon-button"
        aria-label="Command palette"
        aria-haspopup="dialog"
        title="Command palette (Ctrl or ⌘ + K)"
        onClick={show}
      >
        <Search size={17} aria-hidden="true" />
      </Button>
      <dialog
        className="command-palette"
        aria-label="Command palette"
        ref={dialog}
        onClose={() => {
          setOpen(false);
          setPending(false);
        }}
      >
        <header>
          <h2>Command palette</h2>
          <Button className="secondary" onClick={() => dialog.current?.close()}>
            Close
          </Button>
        </header>
        <Input
          ref={input}
          role="combobox"
          aria-label="Search notes or actions"
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={entries.length > 0}
          aria-activedescendant={
            entries.length ? listId + "-" + current : undefined
          }
          placeholder="Find a note or action…"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setError("");
            setResults([]);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              if (entries.length)
                setIndex(
                  (current +
                    entries.length +
                    (event.key === "ArrowDown" ? 1 : -1)) %
                    entries.length,
                );
            } else if (event.key === "Enter" && entries[current]) {
              event.preventDefault();
              void choose(entries[current]);
            }
          }}
        />
        <div className="command-scope">
          <label>
            Search workspace
            <select
              className="input"
              value={scope ?? ""}
              onChange={(event) => {
                setScope((event.target.value as WorkspaceId) || undefined);
                setResults([]);
                setIndex(0);
              }}
            >
              {!scope && <option value="">Choose a workspace</option>}
              {workspaces.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name || "Personal workspace"}
                </option>
              ))}
            </select>
          </label>
          <Button
            className="secondary"
            disabled={!scope || running}
            onClick={() => void rebuild()}
          >
            Rebuild index
          </Button>
        </div>
        {error && <p role="alert">{error}</p>}
        {rebuilt > 0 && !error && !pending && (
          <p role="status">Local index rebuilt.</p>
        )}
        {needle && pending && <p role="status">Searching this device…</p>}
        {needle && !pending && !entries.length && !error && (
          <p role="status">No matching notes or actions.</p>
        )}
        <ul id={listId} role="listbox" aria-label="Commands and search results">
          {entries.map((item, option) => (
            <li
              key={item.id}
              role="option"
              id={listId + "-" + option}
              aria-selected={option === current}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => void choose(item)}
            >
              <strong>{item.title}</strong>
              {item.detail && <span>{item.detail}</span>}
            </li>
          ))}
        </ul>
      </dialog>
    </>
  );
}
