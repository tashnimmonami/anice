import { useEffect, useId, useMemo, useRef, useState, type Ref } from "react";
import { Extension, type Editor } from "@tiptap/core";
import type { Mark, Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useEditorState } from "@tiptap/react";
import { yUndoPluginKey } from "@tiptap/y-tiptap";
import { Button, Input } from "../../ui/Primitives";

type Match = {
  from: number;
  to: number;
  text: string;
  before: string;
  after: string;
};
const highlightKey = new PluginKey<DecorationSet>("noteFind");
const pageSize = 20;

export const NoteFindHighlight = Extension.create({
  name: "noteFindHighlight",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: highlightKey,
        state: {
          init: () => DecorationSet.empty,
          apply(transaction, current) {
            const match = transaction.getMeta(highlightKey) as
              Match | null | undefined;
            if (transaction.docChanged || match === null)
              return DecorationSet.empty;
            if (!match) return current;
            return DecorationSet.create(transaction.doc, [
              Decoration.inline(match.from, match.to, {
                class: "note-find-match",
              }),
            ]);
          },
        },
        props: {
          decorations(state) {
            return highlightKey.getState(state);
          },
        },
      }),
    ];
  },
});

function findMatches(doc: ProseMirrorNode, query: string, matchCase: boolean) {
  if (!query) return [];
  const pattern = new RegExp(
    query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    matchCase ? "gu" : "giu",
  );
  const matches: Match[] = [];
  doc.descendants((block, position) => {
    if (!block.isTextblock) return true;
    let start = 0;
    let text = "";
    function addMatches() {
      for (const match of text.matchAll(pattern)) {
        const index = match.index;
        const end = index + match[0].length;
        matches.push({
          from: position + 1 + start + index,
          to: position + 1 + start + end,
          text: match[0],
          before:
            (index > 40 ? "…" : "") +
            text.slice(Math.max(0, index - 40), index),
          after:
            text.slice(end, end + 40) + (text.length > end + 40 ? "…" : ""),
        });
      }
      text = "";
    }
    block.forEach((node, offset) => {
      if (!node.isText) {
        addMatches();
      } else {
        if (!text) start = offset;
        text += node.text ?? "";
      }
    });
    addMatches();
    return false;
  });
  return matches;
}

function sharedMarks(doc: ProseMirrorNode, { from, to }: Match) {
  let marks: readonly Mark[] | undefined;
  doc.nodesBetween(from, to, (node) => {
    if (node.isText)
      marks = marks?.filter((mark) => mark.isInSet(node.marks)) ?? node.marks;
  });
  return marks;
}

function replaceMatches(
  editor: Editor,
  doc: ProseMirrorNode,
  matches: readonly Match[],
  replacement: string,
) {
  if (!editor.isEditable || editor.state.doc !== doc) return false;
  const transaction = editor.state.tr;
  for (let index = matches.length - 1; index >= 0; index--) {
    const match = matches[index]!;
    if (match.text === replacement) continue;
    const { from, to } = match;
    if (replacement) {
      transaction.replaceWith(
        from,
        to,
        doc.type.schema.text(replacement, sharedMarks(doc, match)),
      );
    } else {
      transaction.delete(from, to);
    }
  }
  if (transaction.docChanged) {
    const undoManager = yUndoPluginKey.getState(editor.state)?.undoManager;
    undoManager?.stopCapturing();
    editor.view.dispatch(transaction);
    undoManager?.stopCapturing();
  }
  return true;
}

type Preview = {
  doc: ProseMirrorNode;
  matches: readonly Match[];
  replacement: string;
};

export function NoteFind({
  editor,
  readOnly,
  trigger,
}: {
  editor: Editor;
  readOnly: boolean;
  trigger: Ref<HTMLButtonElement>;
}) {
  const panelId = useId();
  const previewId = useId();
  const input = useRef<HTMLInputElement>(null);
  const previewTrigger = useRef<HTMLButtonElement>(null);
  const previewCancel = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [replacement, setReplacement] = useState("");
  const [matchCase, setMatchCase] = useState(false);
  const [index, setIndex] = useState(0);
  const [preview, setPreview] = useState<Preview>();
  const [page, setPage] = useState(0);
  const [message, setMessage] = useState("");
  const observedDoc = useEditorState({
    editor,
    selector: ({ editor }) => (open ? editor.state.doc : null),
    equalityFn: Object.is,
  });
  const doc = observedDoc ?? editor.state.doc;
  const matches = useMemo(
    () => findMatches(doc, open ? query : "", matchCase),
    [doc, open, query, matchCase],
  );
  const current = Math.min(index, matches.length - 1);
  const active = matches[current];
  const changes = useMemo(
    () => matches.filter((match) => match.text !== replacement),
    [matches, replacement],
  );
  const stale = preview && (preview.doc !== doc || readOnly);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (preview) previewCancel.current?.focus();
  }, [preview]);

  useEffect(() => {
    if (editor.isDestroyed) return;
    const match = editor.state.doc === doc ? active : undefined;
    if (!match && highlightKey.getState(editor.state) === DecorationSet.empty)
      return;
    editor.view.dispatch(editor.state.tr.setMeta(highlightKey, match ?? null));
  }, [active, doc, editor]);

  function move(step: number) {
    if (!matches.length || editor.state.doc !== doc) return;
    const next = (current + step + matches.length) % matches.length;
    setIndex(next);
    const at = editor.view.domAtPos(matches[next]!.from);
    const element =
      at.node instanceof Element ? at.node : at.node.parentElement;
    // A match in a collapsed section can be read in its snippet without changing disclosure state.
    (element?.getClientRects().length
      ? element
      : element?.closest("[data-type='details']")
    )?.scrollIntoView({ block: "nearest" });
  }

  function showPreview() {
    if (!changes.length || editor.state.doc !== doc || !editor.isEditable)
      return;
    setPreview({ doc, matches: changes, replacement });
    setPage(0);
    dialog.current?.showModal();
  }

  function applyPreview() {
    if (
      !preview ||
      !replaceMatches(editor, preview.doc, preview.matches, preview.replacement)
    ) {
      setMessage(
        "The note changed. Review a new preview before replacing matches.",
      );
      return;
    }
    dialog.current?.close();
    setMessage(
      `Replaced ${preview.matches.length} ${preview.matches.length === 1 ? "match" : "matches"}.`,
    );
  }

  function closePanel() {
    setOpen(false);
    editor.view.focus();
  }

  return (
    <>
      <div>
        <Button
          ref={trigger}
          className="secondary"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => {
            setOpen(true);
            input.current?.focus();
          }}
        >
          {readOnly ? "Find in note" : "Find and replace"}
        </Button>
      </div>
      {open && (
        <section
          id={panelId}
          className="note-find"
          aria-label="Find in note"
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              closePanel();
            }
          }}
        >
          <div className="note-find-fields">
            <label>
              Find in body
              <Input
                ref={input}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setIndex(0);
                  setMessage("");
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    move(event.shiftKey ? -1 : 1);
                  }
                }}
              />
            </label>
            {!readOnly && (
              <label>
                Replace with
                <Input
                  value={replacement}
                  onChange={(event) => {
                    setReplacement(event.target.value);
                    setMessage("");
                  }}
                />
              </label>
            )}
          </div>
          <label className="note-find-case">
            <input
              type="checkbox"
              checked={matchCase}
              onChange={(event) => {
                setMatchCase(event.target.checked);
                setIndex(0);
                setMessage("");
              }}
            />
            Match case
          </label>
          <p role="status">
            {matches.length
              ? `Match ${current + 1} of ${matches.length}`
              : query && "No matches"}
            {message && <span> {message}</span>}
          </p>
          {active && (
            <p className="note-find-snippet">
              {active.before}
              <mark>{active.text}</mark>
              {active.after}
            </p>
          )}
          <div className="actions">
            <Button
              className="secondary"
              disabled={!active}
              onClick={() => move(-1)}
            >
              Previous match
            </Button>
            <Button
              className="secondary"
              disabled={!active}
              onClick={() => move(1)}
            >
              Next match
            </Button>
            {!readOnly && (
              <>
                <Button
                  className="secondary"
                  disabled={!active || active.text === replacement}
                  onClick={() => {
                    if (
                      active &&
                      replaceMatches(editor, doc, [active], replacement)
                    ) {
                      setMessage("Replaced one match.");
                      input.current?.focus();
                    }
                  }}
                >
                  Replace match
                </Button>
                <Button
                  ref={previewTrigger}
                  className="secondary"
                  aria-haspopup="dialog"
                  disabled={!changes.length}
                  onClick={showPreview}
                >
                  Preview replace all
                </Button>
              </>
            )}
            <Button className="secondary" onClick={closePanel}>
              Close find
            </Button>
          </div>
        </section>
      )}
      <dialog
        ref={dialog}
        className="note-replace-preview"
        aria-labelledby={previewId}
        onClose={() => {
          setPreview(undefined);
          if (previewTrigger.current?.disabled) input.current?.focus();
        }}
      >
        <h2 id={previewId}>Preview replacements</h2>
        {preview && (
          <>
            {stale ? (
              <p role="alert">
                The note changed. Review a new preview before replacing matches.
              </p>
            ) : (
              <>
                <p>
                  {preview.matches.length}{" "}
                  {preview.matches.length === 1
                    ? "replacement"
                    : "replacements"}
                </p>
                <ol start={page * pageSize + 1}>
                  {preview.matches
                    .slice(page * pageSize, (page + 1) * pageSize)
                    .map((match) => (
                      <li key={match.from}>
                        <p>
                          <strong>Before</strong> {match.before}
                          <del>{match.text}</del>
                          {match.after}
                        </p>
                        <p>
                          <strong>After</strong> {match.before}
                          {preview.replacement ? (
                            <ins>{preview.replacement}</ins>
                          ) : (
                            <em>(removed)</em>
                          )}
                          {match.after}
                        </p>
                      </li>
                    ))}
                </ol>
                {preview.matches.length > pageSize && (
                  <div className="actions">
                    <Button
                      className="secondary"
                      disabled={page === 0}
                      onClick={() => setPage(page - 1)}
                    >
                      Previous page
                    </Button>
                    <Button
                      className="secondary"
                      disabled={(page + 1) * pageSize >= preview.matches.length}
                      onClick={() => setPage(page + 1)}
                    >
                      Next page
                    </Button>
                  </div>
                )}
              </>
            )}
            <div className="actions">
              <Button
                ref={previewCancel}
                className="secondary"
                onClick={() => dialog.current?.close()}
              >
                Cancel
              </Button>
              <Button
                className="primary"
                disabled={Boolean(stale)}
                onClick={applyPreview}
              >
                Apply replacements
              </Button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
