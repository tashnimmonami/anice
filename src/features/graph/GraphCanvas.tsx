import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
} from "react";
import cytoscape, {
  type Core,
  type ElementDefinition,
  type StylesheetStyle,
} from "cytoscape";
import { LocateFixed, Maximize2, Minus, Plus } from "lucide-react";
import type { NoteId } from "../../domain/workspace";
import { Button } from "../../ui/Primitives";
import { graphPositions, type GraphEdge, type GraphNode } from "./graphModel";
import {
  firstTag,
  readGraphPositions,
  tagColor,
  type saveGraphPosition,
} from "./graphPreferences";

function graphStyle(host: HTMLElement): StylesheetStyle[] {
  const tokens = getComputedStyle(host);
  const color = (key: string) => tokens.getPropertyValue(key).trim();
  return [
    {
      selector: "node",
      style: {
        "background-color": color("--action"),
        "border-color": color("--surface"),
        "border-width": 2,
        label: "data(title)",
        color: color("--ink"),
        "text-background-color": color("--surface"),
        "text-background-opacity": 1,
        "text-background-padding": "3px",
        "text-valign": "bottom",
        "text-margin-y": 6,
        "text-wrap": "ellipsis",
        "text-max-width": "110px",
        "font-family": tokens.fontFamily,
        "font-size": 13,
        "min-zoomed-font-size": 8,
        width: 24,
        height: 24,
      },
    },
    ...Array.from({ length: 6 }, (_, index): StylesheetStyle => ({
      selector: "node[color = " + (index + 1) + "]",
      style: { "background-color": color("--graph-tag-" + (index + 1)) },
    })),
    ...Array.from({ length: 5 }, (_, i): StylesheetStyle => ({
      selector: "node[level = " + i + "]",
      style: { "background-color": color("--recall-level-" + i) },
    })),
    {
      selector: "node.center",
      style: {
        width: 34,
        height: 34,
        "border-width": 3,
        "border-color": color("--ink"),
        "font-weight": 700,
      },
    },
    {
      selector: "node.current",
      style: {
        "underlay-color": color("--focus"),
        "underlay-opacity": 0.3,
        "underlay-padding": 7,
      },
    },
    {
      selector: "edge",
      style: {
        width: 1.5,
        "line-color": color("--muted"),
        "target-arrow-color": color("--muted"),
        "target-arrow-shape": "triangle",
        "curve-style": "bezier",
        opacity: 0.68,
      },
    },
    {
      selector: 'edge[connection = "ai-suggested"]',
      style: { "line-style": "dashed" },
    },
    {
      selector: 'edge[connection = "learning"]',
      style: { "line-style": "dotted" },
    },
  ];
}

export function GraphCanvas({
  nodes,
  edges,
  center,
  selection,
  scope,
  colorByTag,
  noteLevels,
  onSelect,
  onOpen,
  onPosition,
  onReadError,
}: {
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  center?: NoteId;
  selection?: NoteId;
  scope: string;
  colorByTag: boolean;
  noteLevels?: ReadonlyMap<string, number>;
  onSelect(id: NoteId): void;
  onOpen(id: NoteId): void;
  onPosition: typeof saveGraphPosition;
  onReadError(): void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const renderer = useRef<Core>(undefined);
  const callbacks = useRef({ onSelect, onOpen, onPosition, onReadError });
  const defaults = useMemo(
    () => graphPositions(nodes, center),
    [nodes, center],
  );

  useLayoutEffect(() => {
    callbacks.current = { onSelect, onOpen, onPosition, onReadError };
  }, [onSelect, onOpen, onPosition, onReadError]);

  useEffect(() => {
    const container = host.current;
    if (!container) return;
    const cy = cytoscape({
      container,
      style: graphStyle(container),
      layout: { name: "preset", fit: false },
      minZoom: 0.14,
      maxZoom: 3.5,
      pixelRatio: Math.min(2, window.devicePixelRatio),
      boxSelectionEnabled: false,
      autounselectify: true,
    });
    renderer.current = cy;
    cy.on("tap", "node", ({ target }) =>
      callbacks.current.onSelect(target.id() as NoteId),
    );
    cy.on("dbltap", "node", ({ target }) =>
      callbacks.current.onOpen(target.id() as NoteId),
    );
    cy.on("dragfree", "node", ({ target }) =>
      callbacks.current.onPosition(
        scope,
        target.id() as NoteId,
        target.position(),
      ),
    );
    const size = new ResizeObserver(() => cy.resize());
    size.observe(container);
    const theme = new MutationObserver(() => cy.style(graphStyle(container)));
    theme.observe(document.documentElement, {
      attributes: true,
      attributeFilter: [
        "data-appearance",
        "data-family",
        "data-style",
        "data-density",
      ],
    });
    return () => {
      size.disconnect();
      theme.disconnect();
      renderer.current = undefined;
      cy.destroy();
    };
  }, [scope]);

  useEffect(() => {
    const cy = renderer.current;
    if (!cy) return;
    const ids = new Set<string>([
      ...nodes.map(({ id }) => id),
      ...edges.map(({ id }) => id),
    ]);
    const arrange =
      cy.elements().length !== ids.size ||
      cy
        .elements()
        .map((element) => element.id())
        .some((id) => !ids.has(id));
    let saved: ReturnType<typeof readGraphPositions> | undefined;
    if (arrange) {
      try {
        saved = readGraphPositions(scope);
      } catch {
        callbacks.current.onReadError();
      }
    }
    cy.batch(() => {
      cy.elements()
        .filter((element) => !ids.has(element.id()))
        .remove();
      const additions: ElementDefinition[] = [];
      for (const node of nodes) {
        const data = {
          id: node.id,
          title: node.title,
          level: noteLevels ? (noteLevels.get(node.id) ?? 0) : -1,
          color: colorByTag ? tagColor(firstTag(node.tags)) : 0,
        };
        const element = cy.getElementById(node.id);
        if (element.empty())
          additions.push({
            group: "nodes",
            data,
            position: saved?.get(node.id) ?? defaults.get(node.id),
            classes: node.id === center ? "center" : "",
          });
        else {
          element.data(data);
          element.toggleClass("center", node.id === center);
        }
      }
      for (const edge of edges) {
        if (cy.getElementById(edge.id).empty())
          additions.push({ group: "edges", data: { ...edge } });
      }
      cy.add(additions);
    });
    if (arrange) cy.fit(cy.elements(), 42);
  }, [nodes, edges, defaults, center, scope, colorByTag, noteLevels]);

  useEffect(() => {
    const cy = renderer.current;
    if (!cy) return;
    cy.batch(() => {
      cy.nodes(".current").removeClass("current");
      if (selection) cy.getElementById(selection).addClass("current");
    });
  }, [selection, nodes, scope]);

  function zoom(multiplier: number) {
    const cy = renderer.current;
    if (cy)
      cy.zoom({
        level: cy.zoom() * multiplier,
        renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
      });
  }

  function fit() {
    const cy = renderer.current;
    if (cy) cy.fit(cy.elements(), 42);
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    const cy = renderer.current;
    if (!cy) return;
    const offsets: Record<string, { x: number; y: number }> = {
      ArrowRight: { x: -45, y: 0 },
      ArrowLeft: { x: 45, y: 0 },
      ArrowUp: { x: 0, y: 45 },
      ArrowDown: { x: 0, y: -45 },
    };
    if (offsets[event.key]) cy.panBy(offsets[event.key]!);
    else if (event.key === "+" || event.key === "=") zoom(1.25);
    else if (event.key === "-") zoom(0.8);
    else if (event.key === "0") fit();
    else return;
    event.preventDefault();
  }

  return (
    <div className="graph-visual">
      <div
        className="graph-stage"
        role="group"
        aria-label="2D note graph"
        aria-describedby="graph-gestures"
        tabIndex={0}
        onKeyDown={handleKeys}
      >
        <div ref={host} className="graph-canvas" aria-hidden="true" />
      </div>
      <div
        className="actions graph-viewport-actions"
        aria-label="Graph viewport controls"
      >
        <Button
          className="secondary icon-button"
          aria-label="Zoom out"
          onClick={() => zoom(0.8)}
        >
          <Minus size={17} aria-hidden="true" />
        </Button>
        <Button
          className="secondary icon-button"
          aria-label="Zoom in"
          onClick={() => zoom(1.25)}
        >
          <Plus size={17} aria-hidden="true" />
        </Button>
        <Button className="secondary" onClick={fit}>
          <Maximize2 size={17} aria-hidden="true" /> Fit graph
        </Button>
        <Button
          className="secondary"
          disabled={!selection || !nodes.some(({ id }) => id === selection)}
          onClick={() => {
            const cy = renderer.current;
            if (cy && selection) cy.center(cy.getElementById(selection));
          }}
        >
          <LocateFixed size={17} aria-hidden="true" /> Center selection
        </Button>
      </div>
      <p id="graph-gestures" className="graph-help">
        Double-click a node to open its note. Use arrow keys to pan and + or −
        to zoom.
      </p>
    </div>
  );
}
