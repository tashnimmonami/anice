import { Node, mergeAttributes } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { useEffect, useRef, useState } from "react";

const sources = {
  equation: { label: "LaTeX equation", example: "\\frac{a}{b}" },
  diagram: {
    label: "Mermaid diagram",
    example: "flowchart TD\n  A[Start] --> B[Finish]",
  },
};

function MathPreview({ source }: { source: string }) {
  const element = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setError(false);
    element.current?.replaceChildren();
    if (source.length > 6000) setError(true);
    else if (source.trim())
      void import("katex").then(
        ({ default: katex }) => {
          if (!active || !element.current) return;
          try {
            katex.render(source, element.current, {
              displayMode: true,
              output: "mathml",
              trust: false,
              maxExpand: 100,
              maxSize: 10,
              throwOnError: true,
            });
          } catch {
            setError(true);
          }
        },
        () => {
          if (active) setError(true);
        },
      );
    return () => {
      active = false;
    };
  }, [source]);
  return (
    <>
      <div ref={element} className="note-equation-preview" />
      {error && <p role="status">This equation could not be rendered.</p>}
    </>
  );
}

function MermaidPreview({ source }: { source: string }) {
  const [preview, setPreview] = useState<{
    source: string;
    url?: string;
    error?: string;
  }>();
  useEffect(() => {
    if (!source.trim()) return;
    let active = true;
    let url: string | undefined;
    const timer = window.setTimeout(() => {
      void import("./mermaidPreview")
        .then(({ renderMermaid }) => renderMermaid(source))
        .then(
          (svg) => {
            if (!active) return;
            url = URL.createObjectURL(
              new Blob([svg], { type: "image/svg+xml" }),
            );
            setPreview({ source, url });
          },
          (error: unknown) => {
            if (active)
              setPreview({
                source,
                error:
                  error instanceof Error
                    ? error.message
                    : "The diagram could not be rendered.",
              });
          },
        );
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [source]);
  if (!source.trim()) return null;
  if (preview?.source !== source)
    return <p role="status">Rendering diagram…</p>;
  if (preview.error) return <p role="status">{preview.error}</p>;
  return (
    <img
      className="note-diagram-preview"
      src={preview.url}
      alt="Mermaid diagram preview"
    />
  );
}

function SourceBlockView({ node, editor, updateAttributes }: NodeViewProps) {
  const kind = node.type.name === "noteEquation" ? "equation" : "diagram";
  const { label, example } = sources[kind];
  const source = typeof node.attrs.source === "string" ? node.attrs.source : "";
  return (
    <NodeViewWrapper
      as="section"
      className="note-source-block"
      contentEditable={false}
    >
      <strong>{label}</strong>
      <textarea
        aria-label={label + " source"}
        spellCheck={false}
        rows={kind === "equation" ? 2 : 4}
        readOnly={!editor.isEditable}
        placeholder={example}
        value={source}
        onChange={(event) => {
          if (editor.isEditable)
            updateAttributes({ source: event.target.value });
        }}
      />
      {kind === "equation" ? (
        <MathPreview source={source} />
      ) : (
        <MermaidPreview source={source} />
      )}
    </NodeViewWrapper>
  );
}

function sourceBlock(name: string, marker: string) {
  return Node.create({
    name,
    group: "block",
    atom: true,
    isolating: true,
    addAttributes() {
      return {
        source: {
          default: "",
          parseHTML: (element) => element.textContent ?? "",
          rendered: false,
        },
      };
    },
    parseHTML() {
      return [{ tag: "pre[" + marker + "]", priority: 70 }];
    },
    renderHTML({ node }) {
      return ["pre", { [marker]: "" }, String(node.attrs.source ?? "")];
    },
    addNodeView() {
      return ReactNodeViewRenderer(SourceBlockView);
    },
  });
}

export const NoteEquation = sourceBlock("noteEquation", "data-note-equation");
export const NoteDiagram = sourceBlock("noteDiagram", "data-note-diagram");

export const Callout = Node.create({
  name: "callout",
  group: "block",
  content: "block+",
  defining: true,
  parseHTML() {
    return [{ tag: "aside[data-note-callout]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return [
      "aside",
      mergeAttributes(HTMLAttributes, { "data-note-callout": "" }),
      0,
    ];
  },
});
