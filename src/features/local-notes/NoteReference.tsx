import { Node, nodeInputRule, nodePasteRule } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { createContext, useContext, useRef, useState } from "react";
import { Link } from "react-router";
import type { NoteId } from "../../domain/workspace";
import { Button } from "../../ui/Primitives";
import { linkedNoteId, noteHref, type NoteLinkTarget } from "./organization";

export const NoteReferenceTargets = createContext<readonly NoteLinkTarget[]>(
  [],
);

function ReferenceView({ node, updateAttributes, editor }: NodeViewProps) {
  const candidates = useContext(NoteReferenceTargets);
  const id =
    typeof node.attrs.targetId === "string"
      ? linkedNoteId("/notes?note=" + node.attrs.targetId)
      : undefined;
  const target = candidates.find((item) => item.id === id);
  const label =
    typeof node.attrs.label === "string" && node.attrs.label
      ? node.attrs.label
      : "Untitled note";
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState("");

  return (
    <NodeViewWrapper as="span" className="wiki-note" contentEditable={false}>
      {target ? (
        <Link className="wiki-note-link" to={noteHref(target.id)}>
          {target.title}
        </Link>
      ) : (
        <>
          <button
            type="button"
            className="wiki-note-missing"
            aria-haspopup="dialog"
            aria-label={(id ? "Missing note: " : "Unresolved note: ") + label}
            disabled={!editor.isEditable}
            onClick={() => {
              setSelected("");
              dialog.current?.showModal();
            }}
          >
            {label} <span>{id ? "Missing note" : "Unresolved"}</span>
          </button>
          <dialog ref={dialog} aria-label="Resolve note reference">
            <form
              className="organization-form"
              onSubmit={(event) => {
                event.preventDefault();
                const chosen = candidates.find((item) => item.id === selected);
                if (!chosen || !editor.isEditable) return;
                updateAttributes({ targetId: chosen.id });
                dialog.current?.close();
              }}
            >
              <h2>Resolve note reference</h2>
              <p>{label}</p>
              <label>
                Target note
                <select
                  className="input"
                  value={selected}
                  onChange={(event) => setSelected(event.target.value)}
                >
                  <option value="">Choose a note</option>
                  {candidates.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="actions">
                <Button type="submit" className="primary" disabled={!selected}>
                  Resolve reference
                </Button>
                <Button
                  className="secondary"
                  onClick={() => dialog.current?.close()}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </dialog>
        </>
      )}
    </NodeViewWrapper>
  );
}

export const NoteReference = Node.create<{
  resolve(title: string): NoteId | undefined;
}>({
  name: "noteReference",
  group: "inline",
  inline: true,
  atom: true,
  addOptions() {
    return { resolve: () => undefined };
  },
  addAttributes() {
    return {
      targetId: {
        default: null,
        parseHTML: (element) =>
          linkedNoteId(
            "/notes?note=" + (element.getAttribute("data-target-id") ?? ""),
          ) ?? null,
        renderHTML: ({ targetId }) =>
          targetId ? { "data-target-id": targetId } : {},
      },
      label: {
        default: "",
        parseHTML: (element) =>
          element.getAttribute("data-note-reference") ?? "",
        renderHTML: ({ label }) => ({ "data-note-reference": label }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "span[data-note-reference]" }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      HTMLAttributes,
      "[[" + String(node.attrs.label ?? "") + "]]",
    ];
  },
  renderText({ node }) {
    return "[[" + String(node.attrs.label ?? "") + "]]";
  },
  addInputRules() {
    return [
      nodeInputRule({
        find: /\[\[([^[\]\n]{1,140})\]\]$/,
        type: this.type,
        getAttributes: (match) => {
          const label = (match[1] ?? "").trim();
          return { label, targetId: this.options.resolve(label) ?? null };
        },
      }),
    ];
  },
  addPasteRules() {
    return [
      nodePasteRule({
        find: /\[\[([^[\]\n]{1,140})\]\]/g,
        type: this.type,
        getAttributes: (match) => {
          const label = (match[1] ?? "").trim();
          return { label, targetId: this.options.resolve(label) ?? null };
        },
      }),
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(ReferenceView, { as: "span" });
  },
});
