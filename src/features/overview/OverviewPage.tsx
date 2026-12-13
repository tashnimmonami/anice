import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Plus, SlidersHorizontal } from "lucide-react";
import { Link } from "react-router";
import { directory } from "../../app/capabilities";
import type { WorkspaceId } from "../../domain/workspace";
import { Button, Dialog } from "../../ui/Primitives";
import { rememberWorkspace } from "../local-notes/organization";
import {
  dashboardKey,
  dashboardSizeLabels,
  defaultDashboard,
  moveWidget,
  readDashboard,
  writeDashboard,
  type DashboardLayout,
  type DashboardSize,
} from "./dashboardLayout";
import { useDashboardWorkspace } from "./useDashboardWorkspace";
import { getWidget, widgetRegistry } from "./widgetRegistry";
import { WidgetCard } from "./DashboardWidgetCard";

function readSavedLayout() {
  try {
    return {
      layout: readDashboard(localStorage.getItem(dashboardKey)),
      error: "",
    };
  } catch {
    return {
      layout: defaultDashboard,
      error: "The saved dashboard could not be loaded.",
    };
  }
}

export function OverviewPage() {
  const [saved, setSaved] = useState(readSavedLayout);
  const [customizing, setCustomizing] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [writeError, setWriteError] = useState("");
  const [requested, setRequested] = useState<WorkspaceId>();
  const [attempt, setAttempt] = useState(0);
  const [dragging, setDragging] = useState<{
    source: string;
    target?: string;
  }>();
  const drag = useRef<{
    kind: string;
    startX: number;
    startY: number;
    x: number;
    y: number;
    moved: boolean;
  }>(undefined);
  const scrollFrame = useRef<number>(undefined);
  const picker = useRef<HTMLDivElement>(null);
  const workspace = useDashboardWorkspace(requested, attempt);
  const layout = saved.layout;

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === dashboardKey || event.key === null)
        setSaved(readSavedLayout());
    }
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("storage", sync);
      if (scrollFrame.current !== undefined)
        window.cancelAnimationFrame(scrollFrame.current);
    };
  }, []);

  function commit(
    update: (current: DashboardLayout) => DashboardLayout,
    message: string,
  ) {
    setWriteError("");
    try {
      // Re-read the preference so an already committed change from another tab
      // is included even when its storage event has not arrived yet.
      const next = update(readDashboard(localStorage.getItem(dashboardKey)));
      localStorage.setItem(dashboardKey, writeDashboard(next));
      setSaved({ layout: next, error: "" });
      setAnnouncement(message);
      return true;
    } catch {
      setWriteError("The dashboard change could not be saved. Try again.");
      return false;
    }
  }

  function move(kind: string, target: string) {
    return commit(
      (current) => moveWidget(current, kind, target),
      "Widget moved.",
    );
  }

  function resize(kind: string, size: DashboardSize) {
    commit(
      (current) =>
        current.map((widget) =>
          widget.kind === kind ? { ...widget, size } : widget,
        ),
      "Widget resized to " + dashboardSizeLabels[size].toLowerCase() + ".",
    );
  }

  function startDrag(event: PointerEvent<HTMLSpanElement>, kind: string) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const { clientX: x, clientY: y } = event;
    drag.current = { kind, startX: x, startY: y, x, y, moved: false };
  }

  function dropTarget(x: number, y: number) {
    return document
      .elementFromPoint(x, y)
      ?.closest<HTMLElement>(".dashboard-widget")?.dataset.widget;
  }

  function showDropTarget() {
    const current = drag.current;
    if (!current?.moved) return;
    const target = dropTarget(current.x, current.y);
    setDragging((previous) =>
      previous?.source === current.kind && previous.target === target
        ? previous
        : { source: current.kind, target },
    );
  }

  function scrollWhileDragging() {
    scrollFrame.current = undefined;
    const current = drag.current;
    if (!current?.moved) return;
    const edge = 44;
    const delta =
      current.y < edge ? -14 : current.y > window.innerHeight - edge ? 14 : 0;
    if (!delta) return;
    const prior = window.scrollY;
    window.scrollBy({ top: delta, behavior: "instant" });
    if (window.scrollY === prior) return;
    showDropTarget();
    scrollFrame.current = window.requestAnimationFrame(scrollWhileDragging);
  }

  function trackDrag(event: PointerEvent<HTMLSpanElement>) {
    const current = drag.current;
    if (!current || !event.isPrimary) return;
    current.x = event.clientX;
    current.y = event.clientY;
    current.moved ||=
      Math.hypot(current.x - current.startX, current.y - current.startY) > 6;
    showDropTarget();
    if (current.moved && scrollFrame.current === undefined)
      scrollFrame.current = window.requestAnimationFrame(scrollWhileDragging);
  }

  function finishDrag(event?: PointerEvent<HTMLSpanElement>) {
    if (event && !event.isPrimary) return;
    const current = drag.current;
    if (event && current?.moved) {
      const target = dropTarget(event.clientX, event.clientY);
      if (target && target !== current.kind) move(current.kind, target);
    }
    drag.current = undefined;
    if (scrollFrame.current !== undefined)
      window.cancelAnimationFrame(scrollFrame.current);
    scrollFrame.current = undefined;
    setDragging(undefined);
  }

  const editing = customizing && !saved.error;
  const workspaces =
    workspace.state === "ready"
      ? workspace.data.workspaces
      : workspace.state === "loading"
        ? workspace.workspaces
        : undefined;
  const selectedWorkspace =
    workspace.state === "ready" ? workspace.data.workspace.id : requested;

  const available = widgetRegistry.filter(
    ({ id }) => !layout.some(({ kind }) => kind === id),
  );

  return (
    <div className="dashboard">
      <header className="page-heading dashboard-heading">
        <h1>Workspace overview</h1>
        <div className="actions dashboard-toolbar">
          <Link to={directory.path}>Browse capabilities</Link>
          <Button
            className="secondary"
            aria-pressed={editing}
            disabled={!!saved.error}
            onClick={() => {
              finishDrag();
              setCustomizing(!customizing);
            }}
          >
            <SlidersHorizontal size={17} aria-hidden="true" />
            {editing ? "Done customizing" : "Customize dashboard"}
          </Button>
        </div>
      </header>
      <div className="dashboard-settings">
        {workspaces && selectedWorkspace && (
          <label>
            Dashboard workspace
            <select
              className="input"
              value={selectedWorkspace}
              onChange={(event) => {
                const id = event.target.value as WorkspaceId;
                rememberWorkspace(id);
                setRequested(id);
              }}
            >
              {workspaces.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name || "Personal workspace"}
                </option>
              ))}
            </select>
          </label>
        )}
        {(editing || (!layout.length && !saved.error)) && (
          <div ref={picker}>
            <Dialog
              title="Add widget"
              triggerClassName="primary"
              trigger={
                <>
                  <Plus size={17} aria-hidden="true" /> Add widget
                </>
              }
            >
              {(close) => (
                <>
                  {writeError && (
                    <p role="alert" className="dashboard-widget-error">
                      {writeError}
                    </p>
                  )}
                  {available.length ? (
                    <ul className="dashboard-picker">
                      {available.map(
                        ({
                          id,
                          title,
                          description,
                          icon: Icon,
                          defaultSize,
                        }) => (
                          <li key={id}>
                            <Icon size={20} aria-hidden="true" />
                            <div>
                              <strong>{title}</strong>
                              <p>{description}</p>
                            </div>
                            <Button
                              className="secondary"
                              aria-label={"Add " + title}
                              onClick={() => {
                                if (
                                  commit(
                                    (current) =>
                                      current.some(({ kind }) => kind === id)
                                        ? current
                                        : [
                                            ...current,
                                            { kind: id, size: defaultSize },
                                          ],
                                    title + " added.",
                                  )
                                )
                                  close();
                              }}
                            >
                              Add
                            </Button>
                          </li>
                        ),
                      )}
                    </ul>
                  ) : (
                    <p>All available widgets are on your dashboard.</p>
                  )}
                </>
              )}
            </Dialog>
          </div>
        )}
      </div>
      {editing && (
        <p className="dashboard-instructions">
          Drag widgets to move or resize them, or use each widget’s Options.
        </p>
      )}
      {saved.error && (
        <div className="dashboard-widget-error">
          <p role="alert">{saved.error}</p>
          <Button
            className="secondary"
            onClick={() => setSaved(readSavedLayout())}
          >
            Retry layout
          </Button>
        </div>
      )}
      {writeError && (
        <p role="alert" className="dashboard-widget-error">
          {writeError}
        </p>
      )}
      {workspace.state === "error" && (
        <div className="dashboard-widget-error">
          <p role="alert">The local workspace could not be loaded.</p>
          <Button className="secondary" onClick={() => setAttempt(attempt + 1)}>
            Retry workspace
          </Button>
        </div>
      )}
      <span className="sr-only" role="status">
        {announcement}
      </span>
      {layout.length ? (
        <div className="dashboard-grid" aria-label="Dashboard widgets">
          {layout.map((widget, index) => {
            const definition = getWidget(widget.kind);
            return (
              <WidgetCard
                key={widget.kind}
                widget={widget}
                editing={editing}
                dragging={dragging?.source === widget.kind}
                dropTarget={
                  dragging?.target === widget.kind &&
                  dragging.source !== widget.kind
                }
                previous={layout[index - 1]?.kind}
                next={layout[index + 1]?.kind}
                workspace={workspace}
                onMove={(target) => move(widget.kind, target)}
                onResize={(size) => resize(widget.kind, size)}
                onRemove={() => {
                  if (
                    commit(
                      (current) =>
                        current.filter(({ kind }) => kind !== widget.kind),
                      (definition?.title ?? "Widget") + " removed.",
                    )
                  ) {
                    picker.current?.querySelector("button")?.focus();
                  }
                }}
                onDragStart={(event) => startDrag(event, widget.kind)}
                onDragMove={trackDrag}
                onDragEnd={finishDrag}
              />
            );
          })}
        </div>
      ) : (
        <section className="card dashboard-empty">
          <h2>Your dashboard is empty</h2>
          <p>Choose Add widget to put a tool back on your dashboard.</p>
        </section>
      )}
    </div>
  );
}
