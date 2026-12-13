import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import { createPortal } from "react-dom";
import { useEditorState, type Editor } from "@tiptap/react";
import { Fragment, type Node as PMNode } from "@tiptap/pm/model";
import { Selection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { yUndoPluginKey } from "@tiptap/y-tiptap";
import { GripVertical } from "lucide-react";
import { Button } from "../../ui/Primitives";
import { noteCodeLanguages } from "./noteSchema";

const blockCommands = [
  { id: "paragraph", label: "Paragraph", aliases: "text" },
  { id: "heading", label: "Heading", aliases: "title h2" },
  { id: "checklist", label: "Checklist", aliases: "todo task" },
  { id: "table", label: "Table", aliases: "grid" },
  { id: "callout", label: "Callout", aliases: "admonition note" },
  { id: "quote", label: "Quote", aliases: "blockquote" },
  { id: "divider", label: "Divider", aliases: "horizontal rule" },
  { id: "collapse", label: "Collapsible section", aliases: "details toggle" },
  { id: "code", label: "Code block", aliases: "fenced syntax" },
  { id: "equation", label: "LaTeX equation", aliases: "math formula" },
  { id: "diagram", label: "Mermaid diagram", aliases: "flowchart visual" },
] as const;

type Command = (typeof blockCommands)[number];

function insertBlock(
  editor: Editor,
  command: Command,
  range?: { from: number; to: number },
) {
  if (!editor.isEditable) return;
  const chain = editor.chain().focus(undefined, { scrollIntoView: false });
  if (range) chain.deleteRange(range);
  switch (command.id) {
    case "paragraph":
      chain.setParagraph().run();
      break;
    case "heading":
      chain.setHeading({ level: 2 }).run();
      break;
    case "checklist":
      chain.toggleTaskList().run();
      break;
    case "table":
      chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
      break;
    case "callout":
      chain
        .insertContent({ type: "callout", content: [{ type: "paragraph" }] })
        .run();
      break;
    case "quote":
      chain.setBlockquote().run();
      break;
    case "divider":
      chain.setHorizontalRule().run();
      break;
    case "collapse":
      chain
        .insertContent({
          type: "details",
          attrs: { open: true },
          content: [
            {
              type: "detailsSummary",
              content: [{ type: "text", text: "Section title" }],
            },
            { type: "detailsContent", content: [{ type: "paragraph" }] },
          ],
        })
        .run();
      break;
    case "code":
      chain.setCodeBlock().run();
      break;
    case "equation":
      chain.insertContent({ type: "noteEquation" }).run();
      break;
    case "diagram":
      chain.insertContent({ type: "noteDiagram" }).run();
      break;
  }
}

function getSlash(editor: Editor) {
  const { empty, $from, from } = editor.state.selection;
  if (!editor.isEditable || !empty || $from.parent.type.name !== "paragraph")
    return null;
  const text = $from.parent.textBetween(0, $from.parentOffset, "", "\ufffc");
  const query = /^\/([a-z0-9 -]{0,32})$/i.exec(text)?.[1];
  return query === undefined ? null : { query, from: $from.start(), to: from };
}

export function SlashMenu({ editor }: { editor: Editor }) {
  const id = useId();
  const slash = useEditorState({
    editor,
    selector: ({ editor }) => getSlash(editor),
  });
  const key = slash ? slash.from + ":" + slash.query : "";
  const [dismissed, setDismissed] = useState("");
  const [active, setActive] = useState({ key: "", index: 0 });
  const [point, setPoint] = useState<{
    left: number;
    top: number;
    above: boolean;
  }>();
  const options = useMemo(
    () =>
      slash && key !== dismissed
        ? blockCommands.filter((item) =>
            (item.label + " " + item.aliases)
              .toLowerCase()
              .includes(slash.query.toLowerCase().trim()),
          )
        : [],
    [dismissed, key, slash],
  );
  const index = active.key === key ? active.index : 0;
  const open = options.length > 0;
  const to = slash?.to;
  useEffect(() => {
    if (!slash && dismissed) setDismissed("");
  }, [slash, dismissed]);

  useLayoutEffect(() => {
    if (!open || to === undefined) return;
    const position = () => {
      const caret = editor.view.coordsAtPos(to);
      const above = caret.bottom + 220 > window.innerHeight && caret.top > 240;
      setPoint({
        left: Math.max(8, Math.min(caret.left, window.innerWidth - 272)),
        top: above ? caret.top - 6 : caret.bottom + 6,
        above,
      });
    };
    position();
    window.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      window.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    };
  }, [editor, open, to]);

  useEffect(() => {
    if (!open) return;
    const selected = document.getElementById(id + "-" + index);
    selected?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [id, index, open]);

  useEffect(() => {
    if (!slash || !open) return;
    const element = editor.view.dom;
    function keyboard(event: KeyboardEvent) {
      if (event.isComposing || event.altKey || event.metaKey || event.ctrlKey)
        return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setDismissed(key);
      } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        event.preventDefault();
        event.stopPropagation();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive({
          key,
          index: (index + step + options.length) % options.length,
        });
      } else if (event.key === "Enter") {
        const command = options[index];
        if (!command) return;
        event.preventDefault();
        event.stopPropagation();
        insertBlock(editor, command, slash ?? undefined);
      }
    }
    const dismissOnBlur = () => setDismissed(key);
    editor.on("blur", dismissOnBlur);
    element.addEventListener("keydown", keyboard, true);
    return () => {
      editor.off("blur", dismissOnBlur);
      element.removeEventListener("keydown", keyboard, true);
    };
  }, [editor, index, key, open, options, slash]);

  if (!slash || !open || !point) return null;
  return createPortal(
    <div
      className="note-slash-menu"
      data-above={point.above}
      style={{ left: point.left, top: point.top }}
    >
      <p className="sr-only" role="status">
        {options.length} block commands. Use arrow keys and Enter.
      </p>
      <ul aria-label="Block commands">
        {options.map((item, option) => (
          <li key={item.id} id={id + "-" + option}>
            <Button
              aria-current={option === index}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insertBlock(editor, item, slash)}
            >
              {item.label}
            </Button>
          </li>
        ))}
      </ul>
    </div>,
    document.body,
  );
}

const blockNames: Record<string, string> = {
  paragraph: "Paragraph",
  heading: "Heading",
  taskList: "Checklist",
  table: "Table",
  callout: "Callout",
  blockquote: "Quote",
  horizontalRule: "Divider",
  details: "Collapsible section",
  codeBlock: "Code block",
  noteEquation: "LaTeX equation",
  noteDiagram: "Mermaid diagram",
  bulletList: "Bullet list",
  orderedList: "Numbered list",
};

function moveBlock(view: EditorView, from: number, to: number, focus: boolean) {
  if (!view.editable || from === to) return false;
  const { doc, tr, selection } = view.state;
  if (from < 0 || to < 0 || from >= doc.childCount || to >= doc.childCount)
    return false;
  const nodes = Array.from({ length: doc.childCount }, (_, index) =>
    doc.child(index),
  );
  const moving = nodes[from]!;
  const oldStart = nodes
    .slice(0, from)
    .reduce((total, node) => total + node.nodeSize, 0);
  const oldSelection = selection.from - oldStart;
  const start = Math.min(from, to);
  const end = Math.max(from, to);
  const left = nodes
    .slice(0, start)
    .reduce((total, node) => total + node.nodeSize, 0);
  const right =
    left +
    nodes
      .slice(start, end + 1)
      .reduce((total, node) => total + node.nodeSize, 0);
  nodes.splice(from, 1);
  nodes.splice(to, 0, moving);
  const undoManager = yUndoPluginKey.getState(view.state)?.undoManager;
  undoManager?.stopCapturing();
  tr.replaceWith(left, right, Fragment.from(nodes.slice(start, end + 1)));
  const newStart = nodes
    .slice(0, to)
    .reduce((total, node) => total + node.nodeSize, 0);
  const offset = Math.max(0, Math.min(oldSelection, moving.nodeSize - 1));
  tr.setSelection(Selection.near(tr.doc.resolve(newStart + offset), 1));
  view.dispatch(tr);
  undoManager?.stopCapturing();
  if (focus) view.focus();
  return true;
}

export function moveSelectedBlock(view: EditorView, direction: number) {
  const index = view.state.selection.$from.index(0);
  return moveBlock(view, index, index + direction, true);
}

function ReorderBlocks({ editor }: { editor: Editor }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <details
      className="note-block-tools"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary>Reorder blocks</summary>
      {expanded && <BlockOrder editor={editor} />}
    </details>
  );
}

function BlockOrder({ editor }: { editor: Editor }) {
  const token = useId();
  const [dragged, setDragged] = useState<number | null>(null);
  const dragDocument = useRef<PMNode>(null);
  const list = useRef<HTMLOListElement>(null);
  const [message, setMessage] = useState("");
  const blocks = useEditorState({
    editor,
    selector: ({ editor }) => {
      const blocks: string[] = [];
      editor.state.doc.forEach((node) => {
        const text = node.textContent.trim().slice(0, 70);
        blocks.push(
          (blockNames[node.type.name] ?? node.type.name) +
            (text ? " — " + text : ""),
        );
      });
      return blocks;
    },
  });
  function move(from: number, to: number, retainFocus = false) {
    if (!moveBlock(editor.view, from, to, false)) return;
    setMessage("Block " + (from + 1) + " moved to position " + (to + 1) + ".");
    if (retainFocus)
      window.requestAnimationFrame(() => {
        const controls = list.current?.children[
          to
        ]?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)");
        if (controls?.length)
          controls[to > from ? controls.length - 1 : 0]?.focus();
      });
  }
  function drop(event: DragEvent, target: number) {
    event.preventDefault();
    const data = event.dataTransfer.getData("application/x-anice-block");
    if (dragged !== null && data === token + ":" + dragged) {
      if (dragDocument.current === editor.state.doc) move(dragged, target);
      else setMessage("The note changed. Start the drag again.");
    }
    setDragged(null);
  }
  return (
    <>
      <ol className="note-block-order" ref={list}>
        {blocks.map((name, index) => (
          <li
            key={index}
            data-dragging={dragged === index}
            onDragOver={(event) => {
              if (dragged !== null) event.preventDefault();
            }}
            onDrop={(event) => drop(event, index)}
          >
            <span
              draggable
              onDragStart={(event) => {
                event.dataTransfer.setData(
                  "application/x-anice-block",
                  token + ":" + index,
                );
                event.dataTransfer.effectAllowed = "move";
                dragDocument.current = editor.state.doc;
                setDragged(index);
              }}
              onDragEnd={() => setDragged(null)}
            >
              <GripVertical size={16} aria-hidden="true" /> {name}
            </span>
            <Button
              aria-label={"Move block " + (index + 1) + " up"}
              disabled={index === 0}
              onClick={() => move(index, index - 1, true)}
            >
              ↑
            </Button>
            <Button
              aria-label={"Move block " + (index + 1) + " down"}
              disabled={index === blocks.length - 1}
              onClick={() => move(index, index + 1, true)}
            >
              ↓
            </Button>
          </li>
        ))}
      </ol>
      <p role="status">{message}</p>
    </>
  );
}

export function BlockControls({ editor }: { editor: Editor }) {
  const { inTable, language } = useEditorState({
    editor,
    selector: ({ editor }) => ({
      inTable: editor.isActive("table"),
      language: editor.isActive("codeBlock")
        ? String(editor.getAttributes("codeBlock").language ?? "")
        : null,
    }),
  });
  return (
    <div className="note-advanced-controls">
      <details className="note-block-tools">
        <summary>Insert block</summary>
        <div className="note-block-options">
          {blockCommands.map((command) => (
            <Button
              key={command.id}
              onClick={(event) => {
                const details = event.currentTarget.closest("details");
                if (details) details.open = false;
                insertBlock(editor, command);
              }}
            >
              {command.label}
            </Button>
          ))}
        </div>
      </details>
      <ReorderBlocks editor={editor} />
      {language !== null && (
        <label className="note-code-language">
          <span>Code language</span>
          <select
            className="input"
            value={noteCodeLanguages.includes(language) ? language : ""}
            onChange={(event) =>
              editor
                .chain()
                .focus(undefined, { scrollIntoView: false })
                .updateAttributes("codeBlock", {
                  language: event.target.value || null,
                })
                .run()
            }
          >
            <option value="">Auto detect</option>
            {noteCodeLanguages.map((item) => (
              <option value={item} key={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      )}
      {inTable && (
        <details className="note-block-tools">
          <summary>Table options</summary>
          <div className="note-block-options">
            <Button onClick={() => editor.chain().focus().addRowAfter().run()}>
              Add row
            </Button>
            <Button
              onClick={() => editor.chain().focus().addColumnAfter().run()}
            >
              Add column
            </Button>
            <Button onClick={() => editor.chain().focus().deleteRow().run()}>
              Delete row
            </Button>
            <Button onClick={() => editor.chain().focus().deleteColumn().run()}>
              Delete column
            </Button>
            <Button onClick={() => editor.chain().focus().deleteTable().run()}>
              Delete table
            </Button>
          </div>
        </details>
      )}
    </div>
  );
}
