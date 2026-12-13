import {
  learningOf,
  levels,
  measured,
  type Flashcard,
} from "../../domain/learning";
import { usePlanningClock } from "../planning/usePlanningClock";
import { useDashboardWorkspace } from "../overview/useDashboardWorkspace";
import { LearningGraph } from "../learning/LearningGraph";
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { LocalWorkspace, NoteId } from "../../domain/workspace";
import { Button, Input } from "../../ui/Primitives";
import { ErrorBoundary } from "../../ui/ErrorBoundary";
import { noteHref } from "../local-notes/organization";
import { GraphCanvas } from "./GraphCanvas";
import {
  graphMatches,
  noteNeighborhood,
  workspaceOrder,
  type GraphMode,
  type GraphNode,
  type WorkspaceGraph,
} from "./graphModel";
import {
  firstTag,
  graphPositionKey,
  saveGraphPosition,
  tagColor,
} from "./graphPreferences";
import { useGraph } from "./useGraph";

const pageSize = 120;
const edgeLimit = 500;

function orderedOptions(values: ReadonlyMap<string, string>) {
  return [...values].sort((a, b) => a[1].localeCompare(b[1]));
}

export function GraphPage() {
  const [params, setParams] = useSearchParams();
  const [attempt, setAttempt] = useState(0);
  const mode: GraphMode = params.get("view") === "global" ? "global" : "local";
  const focus = mode === "local" ? params.get("note") : null;
  const requested = params.get("workspace");
  const snapshot = useGraph(requested, requested ? null : focus, attempt);
  const denied =
    snapshot.status === "unavailable" ||
    (snapshot.status === "ready" &&
      !!focus &&
      !snapshot.graph.nodes.has(focus as NoteId));

  return (
    <div className="graph-page">
      <header className="page-heading">
        <h1>Knowledge graph</h1>
      </header>
      {snapshot.status === "loading" && (
        <p role="status">Reading saved note links…</p>
      )}
      {snapshot.status === "error" && (
        <div className="card graph-state">
          <p role="alert">The workspace graph could not be loaded.</p>
          <Button className="secondary" onClick={() => setAttempt(attempt + 1)}>
            Retry graph
          </Button>
        </div>
      )}
      {denied && (
        <div className="card graph-state">
          <p>
            {focus
              ? "This note is unavailable in the graph."
              : "This workspace is unavailable."}
          </p>
          <Link to="/graph?view=global">Open your workspace graph</Link>
        </div>
      )}
      {snapshot.status === "ready" && !denied && (
        <GraphWorkspace
          key={snapshot.workspace.id}
          graph={snapshot.graph}
          workspace={snapshot.workspace}
          workspaces={snapshot.workspaces}
          mode={mode}
          focus={focus as NoteId | null}
          onWorkspace={(workspace) =>
            setParams({
              workspace,
              ...(mode === "global" && { view: "global" }),
            })
          }
          onView={(view, note) =>
            setParams({
              workspace: snapshot.workspace.id,
              ...(view === "global"
                ? { view: "global" }
                : note
                  ? { note }
                  : {}),
            })
          }
        />
      )}
    </div>
  );
}

function GraphWorkspace({
  graph,
  workspace,
  workspaces,
  focus,
  mode,
  onWorkspace,
  onView,
}: {
  graph: WorkspaceGraph;
  workspace: LocalWorkspace;
  workspaces: LocalWorkspace[];
  focus: NoteId | null;
  mode: GraphMode;
  onWorkspace(id: string): void;
  onView(view: GraphMode, note?: NoteId): void;
}) {
  const navigate = useNavigate();
  const [graphParams] = useSearchParams();
  const [progress, setProgress] = useState(graphParams.has("topic"));
  const learning = useDashboardWorkspace(workspace.id, 0, progress);
  const data =
    progress &&
    learning.state === "ready" &&
    learning.data.workspace.id === workspace.id
      ? learning.data
      : undefined;
  const now = usePlanningClock(progress);
  const noteLevels = useMemo(() => {
    if (!data) return undefined;
    const state = learningOf(data.items),
      groups = new Map<string, Flashcard[]>();
    for (const card of state.cards)
      if (card.note) {
        const group = groups.get(card.note) ?? [];
        group.push(card);
        groups.set(card.note, group);
      }
    return new Map(
      [...groups].map(([id, cards]) => [
        id,
        levels.indexOf(measured(state, cards, now)),
      ]),
    );
  }, [data, now]);
  const [subject, setSubject] = useState("");
  const [project, setProject] = useState("");
  const [isolated, setIsolated] = useState(false);
  const [colorByTag, setColorByTag] = useState(true);
  const [query, setQuery] = useState("");
  const [resultsLimit, setResultsLimit] = useState(16);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<NoteId>();
  const [positionError, setPositionError] = useState("");
  const [canvasRevision, setCanvasRevision] = useState(0);
  const [announcement, setAnnouncement] = useState("");

  const order = useMemo(() => workspaceOrder(graph), [graph]);
  const defaultCenter = useMemo(
    () =>
      order.reduce<GraphNode | undefined>(
        (recent, node) =>
          !recent || node.modifiedAt > recent.modifiedAt ? node : recent,
        undefined,
      )?.id,
    [order],
  );
  const center = mode === "local" ? (focus ?? defaultCenter) : undefined;
  const local = useMemo(() => noteNeighborhood(graph, center), [graph, center]);
  const matching = useMemo(
    () =>
      order.filter(
        (node) =>
          (!subject ||
            !graph.subjects.has(subject) ||
            node.subjects.includes(subject)) &&
          (!project ||
            !graph.projects.has(project) ||
            node.projects.includes(project)) &&
          (!isolated || (graph.adjacent.get(node.id)?.size ?? 0) === 0),
      ),
    [order, graph, subject, project, isolated],
  );

  const scope = useMemo(() => {
    if (mode === "global") return matching;
    return matching.filter((node) => node.id !== center && local.has(node.id));
  }, [mode, matching, center, local]);
  const rendered = center ? scope.length + 1 : scope.length;
  const perPage = center ? pageSize - 1 : pageSize;
  const pageTotal = Math.max(1, Math.ceil(scope.length / perPage));
  const currentPage = Math.min(page, pageTotal - 1);
  const nodes = useMemo(() => {
    const visible = scope.slice(
      currentPage * perPage,
      (currentPage + 1) * perPage,
    );
    const anchor = center && graph.nodes.get(center);
    return anchor ? [anchor, ...visible] : visible;
  }, [scope, currentPage, perPage, center, graph]);
  const nodeIds = useMemo(() => new Set(nodes.map(({ id }) => id)), [nodes]);
  const scopedIds = useMemo(
    () => new Set([...(center ? [center] : []), ...scope.map(({ id }) => id)]),
    [center, scope],
  );
  const visibleLinks = useMemo(
    () =>
      graph.edges.filter(
        ({ source, target }) => nodeIds.has(source) && nodeIds.has(target),
      ),
    [graph, nodeIds],
  );
  const edges = useMemo(() => {
    if (!center || visibleLinks.length <= edgeLimit)
      return visibleLinks.slice(0, edgeLimit);
    return [
      ...visibleLinks.filter(
        ({ source, target }) => source === center || target === center,
      ),
      ...visibleLinks.filter(
        ({ source, target }) => source !== center && target !== center,
      ),
    ].slice(0, edgeLimit);
  }, [visibleLinks, center]);
  const selection =
    selected && nodeIds.has(selected) ? selected : (center ?? nodes[0]?.id);
  const current = selection && graph.nodes.get(selection);
  const search = useMemo(
    () => matching.filter((node) => graphMatches(node, query)),
    [matching, query],
  );
  const scopeKey = workspace.id + ":" + (center ? "local:" + center : "global");

  function switchView(view: GraphMode, note?: NoteId) {
    if (view === "local") setIsolated(false);
    setPage(0);
    setSelected(note);
    setAnnouncement("");
    setPositionError("");
    onView(view, note);
  }

  function selectNote(id: NoteId) {
    if (mode === "local" && !local.has(id)) {
      switchView("local", id);
      return;
    }
    const index = scope.findIndex((node) => node.id === id);
    if (index >= 0) setPage(Math.floor(index / perPage));
    setSelected(id);
  }

  function savePosition(
    scope: string,
    id: NoteId,
    position: { x: number; y: number },
  ) {
    try {
      saveGraphPosition(scope, id, position);
      setPositionError("");
      setAnnouncement("Node position saved on this device.");
    } catch {
      setPositionError("This node position could not be saved.");
    }
  }

  const visibleTags =
    colorByTag && !progress
      ? [
          ...new Set(
            nodes
              .map(({ tags }) => firstTag(tags))
              .filter((tag): tag is string => !!tag),
          ),
        ].sort()
      : [];

  return (
    <>
      <label>
        <input
          type="checkbox"
          checked={progress}
          onChange={(e) => setProgress(e.target.checked)}
        />{" "}
        Show learning progress
      </label>
      {data && (
        <LearningGraph
          workspace={workspace.id}
          graph={graph}
          data={data}
          now={now}
        />
      )}
      {progress && !data && (
        <p role="status">
          {learning.state === "loading"
            ? "Loading topic evidence…"
            : "Topic evidence unavailable."}
        </p>
      )}
      <section className="card graph-settings" aria-label="Graph controls">
        <div className="actions graph-modes">
          <Button
            className="secondary"
            aria-pressed={mode === "local"}
            onClick={() => switchView("local", selection)}
          >
            Local graph
          </Button>
          <Button
            className="secondary"
            aria-pressed={mode === "global" && !isolated}
            onClick={() => {
              setIsolated(false);
              switchView("global");
            }}
          >
            Workspace graph
          </Button>
          <Button
            className="secondary"
            aria-pressed={isolated}
            onClick={() => {
              setIsolated(!isolated);
              switchView("global");
            }}
          >
            Isolated notes
          </Button>
        </div>
        <div className="graph-filters">
          <label>
            Graph workspace
            <select
              className="input"
              value={workspace.id}
              onChange={(event) => onWorkspace(event.target.value)}
            >
              {workspaces.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name ?? "Personal workspace"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Subject filter
            <select
              className="input"
              value={graph.subjects.has(subject) ? subject : ""}
              onChange={(event) => {
                setSubject(event.target.value);
                setPage(0);
              }}
            >
              <option value="">All subjects</option>
              {orderedOptions(graph.subjects).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Project filter
            <select
              className="input"
              value={graph.projects.has(project) ? project : ""}
              onChange={(event) => {
                setProject(event.target.value);
                setPage(0);
              }}
            >
              <option value="">All projects</option>
              {orderedOptions(graph.projects).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="actions graph-preferences">
          <label>
            <input
              type="checkbox"
              checked={colorByTag && !progress}
              disabled={progress}
              onChange={(event) => setColorByTag(event.target.checked)}
            />{" "}
            Color by tag
          </label>
          <details>
            <summary>About filters and links</summary>
            <p>
              Use a tag such as subject:Biology to assign a subject, or link a
              note to an examination plan. Project membership comes from tasks
              that link both a project and a note.
            </p>
            <p>
              Solid arrows show saved note links. Incoming arrows are backlinks.
            </p>
          </details>
        </div>
      </section>
      <div className="graph-layout">
        <section className="card graph-panel" aria-label="Graph view">
          <div className="graph-panel-heading">
            <h2>
              {center
                ? graph.nodes.get(center)?.title
                : isolated
                  ? "Isolated notes"
                  : "Workspace connections"}
            </h2>
            <p className="graph-help">
              {nodes.length} of {rendered} {rendered === 1 ? "note" : "notes"}{" "}
              on the canvas · {edges.length} explicit{" "}
              {edges.length === 1 ? "link" : "links"}
            </p>
          </div>
          {nodes.length ? (
            <>
              <ErrorBoundary
                key={scopeKey + ":" + canvasRevision}
                fallback={
                  <p role="alert">
                    The visual graph could not open. Use the note list to
                    explore links.
                  </p>
                }
              >
                <GraphCanvas
                  nodes={nodes}
                  edges={edges}
                  center={center}
                  selection={selection}
                  scope={scopeKey}
                  colorByTag={colorByTag && !progress}
                  noteLevels={noteLevels}
                  onSelect={selectNote}
                  onOpen={(id) => void navigate(noteHref(id))}
                  onPosition={savePosition}
                  onReadError={() =>
                    setPositionError("Saved positions could not be read.")
                  }
                />
              </ErrorBoundary>
              {visibleLinks.length > edgeLimit && (
                <p className="graph-help">
                  The canvas displays the first {edgeLimit} links on this page.
                  Related notes lists all links for the selected note in this
                  view.
                </p>
              )}
              {center && !graph.adjacent.get(center)?.size && (
                <p>This note has no links to other notes in this workspace.</p>
              )}
              <div className="actions">
                {pageTotal > 1 && (
                  <>
                    <Button
                      className="secondary"
                      disabled={currentPage === 0}
                      onClick={() => setPage(currentPage - 1)}
                    >
                      Previous graph page
                    </Button>
                    <span aria-live="polite">
                      Page {currentPage + 1} of {pageTotal}
                    </span>
                    <Button
                      className="secondary"
                      disabled={currentPage >= pageTotal - 1}
                      onClick={() => setPage(currentPage + 1)}
                    >
                      Next graph page
                    </Button>
                  </>
                )}
                <Button
                  className="secondary"
                  onClick={() => {
                    try {
                      localStorage.removeItem(graphPositionKey(scopeKey));
                      setCanvasRevision(canvasRevision + 1);
                      setPositionError("");
                      setAnnouncement("Graph positions reset.");
                    } catch {
                      setPositionError("Saved positions could not be reset.");
                    }
                  }}
                >
                  Reset positions
                </Button>
              </div>
            </>
          ) : (
            <p>
              {graph.nodes.size
                ? "No notes match these filters."
                : "Create a note and link it to another note to begin exploring."}
            </p>
          )}
          {isolated && (
            <p className="graph-help">
              Isolated notes have no links to other accessible notes in this
              workspace.
            </p>
          )}
          {visibleTags.length > 0 && (
            <details className="graph-tag-key">
              <summary>Tag color key</summary>
              <ul>
                {visibleTags.map((tag) => (
                  <li key={tag}>
                    <span aria-hidden="true" data-graph-color={tagColor(tag)} />
                    {tag}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {positionError && <p role="alert">{positionError}</p>}
          <span className="sr-only" role="status">
            {announcement}
          </span>
        </section>
        <aside className="graph-sidebar" aria-label="Explore graph notes">
          <section className="card graph-panel" aria-label="Find graph notes">
            <label>
              Find a note
              <Input
                type="search"
                value={query}
                placeholder="Search titles or tags"
                onChange={(event) => {
                  setQuery(event.target.value);
                  setResultsLimit(16);
                }}
              />
            </label>
            {(query.trim() || mode === "global") && (
              <div className="graph-result-list">
                <p className="graph-help">
                  {search.length} matching{" "}
                  {search.length === 1 ? "note" : "notes"}
                </p>
                {search.length ? (
                  <ul aria-label="Graph search results">
                    {search.slice(0, resultsLimit).map((node) => (
                      <li key={node.id}>
                        <Button
                          className="secondary graph-result"
                          aria-pressed={selection === node.id}
                          onClick={() => selectNote(node.id)}
                        >
                          {node.title}
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>No matching notes in this workspace.</p>
                )}
                {search.length > resultsLimit && (
                  <Button
                    className="secondary"
                    onClick={() => setResultsLimit(resultsLimit + 16)}
                  >
                    Show more notes
                  </Button>
                )}
              </div>
            )}
          </section>
          {current && (
            <section className="card graph-panel" aria-label="Related notes">
              <h2>{current.title}</h2>
              {noteLevels && (
                <p>
                  Linked card performance ·{" "}
                  {levels[noteLevels.get(current.id) ?? 0]}
                </p>
              )}
              <div className="actions">
                <Link className="action" to={noteHref(current.id)}>
                  Open note
                </Link>
                {current.id !== center && (
                  <Button
                    className="secondary"
                    onClick={() => switchView("local", current.id)}
                  >
                    Explore local graph
                  </Button>
                )}
              </div>
              {!!current.tags.length && (
                <p className="graph-help">Tags · {current.tags.join(", ")}</p>
              )}
              <RelationList
                key={"out:" + current.id}
                title="Links from this note"
                ids={graph.outgoing.get(current.id)}
                visible={scopedIds}
                graph={graph}
              />
              <RelationList
                key={"in:" + current.id}
                title="Backlinks"
                ids={graph.incoming.get(current.id)}
                visible={scopedIds}
                graph={graph}
              />
            </section>
          )}
        </aside>
      </div>
    </>
  );
}

function RelationList({
  title,
  ids,
  visible,
  graph,
}: {
  title: string;
  ids?: ReadonlySet<NoteId>;
  visible: ReadonlySet<NoteId>;
  graph: WorkspaceGraph;
}) {
  const [limit, setLimit] = useState(12);
  const related = [...(ids ?? [])]
    .flatMap((id) => {
      const note = visible.has(id) && graph.nodes.get(id);
      return note ? [note] : [];
    })
    .sort((a, b) => a.title.localeCompare(b.title));
  return (
    <section className="graph-result-list" aria-label={title}>
      <h3>{title}</h3>
      {related.length ? (
        <ul>
          {related.slice(0, limit).map(({ id, title }) => (
            <li key={id}>
              <Link to={noteHref(id)}>{title}</Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="graph-help">No links in this view.</p>
      )}
      {related.length > limit && (
        <Button className="secondary" onClick={() => setLimit(limit + 12)}>
          Show more links
        </Button>
      )}
    </section>
  );
}
