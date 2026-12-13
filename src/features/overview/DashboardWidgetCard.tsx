import { useRef, useState, type PointerEvent } from "react";
import { GripVertical, Scaling } from "lucide-react";
import { ErrorBoundary } from "../../ui/ErrorBoundary";
import { Button } from "../../ui/Primitives";
import {
  dashboardSizeLabels,
  dashboardSizes,
  type DashboardSize,
  type DashboardWidget,
} from "./dashboardLayout";
import type { useDashboardWorkspace } from "./useDashboardWorkspace";
import { getWidget } from "./widgetRegistry";

export function WidgetCard({
  widget,
  editing,
  dragging,
  dropTarget,
  previous,
  next,
  workspace,
  onMove,
  onResize,
  onRemove,
  onDragStart,
  onDragMove,
  onDragEnd,
}: {
  widget: DashboardWidget;
  editing: boolean;
  dragging: boolean;
  dropTarget: boolean;
  previous?: string;
  next?: string;
  workspace: ReturnType<typeof useDashboardWorkspace>;
  onMove(target: string): boolean;
  onResize(size: DashboardSize): void;
  onRemove(): void;
  onDragStart(event: PointerEvent<HTMLSpanElement>): void;
  onDragMove(event: PointerEvent<HTMLSpanElement>): void;
  onDragEnd(event?: PointerEvent<HTMLSpanElement>): void;
}) {
  const definition = getWidget(widget.kind);
  const Icon = definition?.icon;
  const title = definition?.title ?? "Unavailable widget";
  const headingId = "dashboard-widget-" + widget.kind;
  const [retry, setRetry] = useState(0);
  const [sizeHint, setSizeHint] = useState<DashboardSize>();
  const resizeStart = useRef<{ x: number; y: number }>(undefined);
  const menu = useRef<HTMLDetailsElement>(null);

  function sizeFromPointer(event: PointerEvent<HTMLSpanElement>) {
    if (!resizeStart.current) return widget.size;
    const dx = event.clientX - resizeStart.current.x;
    const dy = event.clientY - resizeStart.current.y;
    const distance = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    const steps = Math.sign(distance) * Math.floor(Math.abs(distance) / 42);
    const index = Math.max(
      0,
      Math.min(
        dashboardSizes.length - 1,
        dashboardSizes.indexOf(widget.size) + steps,
      ),
    );
    return dashboardSizes[index]!;
  }

  function moveFromMenu(target: string) {
    if (onMove(target)) {
      if (menu.current) menu.current.open = false;
      window.requestAnimationFrame(() =>
        menu.current?.querySelector("summary")?.focus(),
      );
    }
  }

  const renderKey =
    definition?.source === "workspace" && workspace.state === "ready"
      ? workspace.data.workspace.id
      : "device";
  return (
    <section
      className="card dashboard-widget"
      aria-labelledby={headingId}
      data-size={widget.size}
      data-widget={widget.kind}
      data-dragging={dragging || undefined}
      data-drop={dropTarget || undefined}
    >
      <header className="dashboard-widget-heading">
        {Icon && (
          <span className="dashboard-widget-icon">
            <Icon size={19} aria-hidden="true" />
          </span>
        )}
        <h2 id={headingId}>{title}</h2>
        {editing && (
          <div className="dashboard-widget-controls">
            <span
              onPointerDown={onDragStart}
              onPointerMove={onDragMove}
              onPointerUp={onDragEnd}
              onLostPointerCapture={() => onDragEnd()}
              className="dashboard-drag-handle"
              title="Drag to reorder"
              aria-hidden="true"
            >
              <GripVertical size={19} />
            </span>
            <details
              ref={menu}
              className="dashboard-widget-menu"
              onKeyDown={(event) => {
                if (event.key === "Escape" && event.currentTarget.open) {
                  event.stopPropagation();
                  event.currentTarget.open = false;
                  event.currentTarget.querySelector("summary")?.focus();
                }
              }}
            >
              <summary aria-label={"Options for " + title}>Options</summary>
              <div className="dashboard-menu-popover">
                <Button
                  className="secondary"
                  disabled={!previous}
                  onClick={() => previous && moveFromMenu(previous)}
                >
                  Move earlier
                </Button>
                <Button
                  className="secondary"
                  disabled={!next}
                  onClick={() => next && moveFromMenu(next)}
                >
                  Move later
                </Button>
                <label>
                  Widget size
                  <select
                    className="input"
                    value={widget.size}
                    onChange={(event) =>
                      onResize(event.target.value as DashboardSize)
                    }
                  >
                    {dashboardSizes.map((size) => (
                      <option key={size} value={size}>
                        {dashboardSizeLabels[size]}
                      </option>
                    ))}
                  </select>
                </label>
                <Button className="secondary" onClick={onRemove}>
                  Remove widget
                </Button>
              </div>
            </details>
          </div>
        )}
      </header>
      <div className="dashboard-widget-body">
        <ErrorBoundary
          key={renderKey + ":" + retry}
          fallback={
            <div className="dashboard-widget-error">
              <p role="alert">This widget could not open.</p>
              <Button className="secondary" onClick={() => setRetry(retry + 1)}>
                Retry widget
              </Button>
            </div>
          }
        >
          {!definition ? (
            <p>This widget is unavailable in this version.</p>
          ) : definition.source === "device" ? (
            <definition.View />
          ) : workspace.state === "ready" ? (
            <definition.View data={workspace.data} size={widget.size} />
          ) : workspace.state === "loading" ? (
            <p role="status">Loading workspace…</p>
          ) : (
            <p>
              {workspace.state === "unavailable"
                ? "No unlocked workspace is available."
                : "Workspace data is unavailable."}
            </p>
          )}
        </ErrorBoundary>
      </div>
      {editing && (
        <span
          aria-hidden="true"
          className="dashboard-resize-handle"
          title="Drag to resize"
          onPointerDown={(event) => {
            if (event.button !== 0 || !event.isPrimary) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            resizeStart.current = { x: event.clientX, y: event.clientY };
            setSizeHint(widget.size);
          }}
          onPointerMove={(event) => {
            if (resizeStart.current) setSizeHint(sizeFromPointer(event));
          }}
          onPointerUp={(event) => {
            if (!resizeStart.current) return;
            const size = sizeFromPointer(event);
            resizeStart.current = undefined;
            setSizeHint(undefined);
            if (size !== widget.size) onResize(size);
          }}
          onLostPointerCapture={() => {
            resizeStart.current = undefined;
            setSizeHint(undefined);
          }}
        >
          {sizeHint && <span>{dashboardSizeLabels[sizeHint]}</span>}
          <Scaling size={18} />
        </span>
      )}
    </section>
  );
}
