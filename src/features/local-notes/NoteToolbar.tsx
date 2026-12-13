import { useRef, useState, type RefObject } from "react";
import { Link } from "react-router";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  Bold,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import { Button, Input } from "../../ui/Primitives";
import { noteLink } from "./noteSchema";
import { linkedNoteId, noteHref, type NoteLinkTarget } from "./organization";

const textColors = [
  { label: "Default", value: "" },
  { label: "Berry", value: "var(--note-berry)" },
  { label: "Ocean", value: "var(--note-ocean)" },
  { label: "Pine", value: "var(--note-pine)" },
];
const highlights = [
  { label: "None", value: "" },
  { label: "Amber", value: "var(--note-amber-highlight)" },
  { label: "Mint", value: "var(--note-mint-highlight)" },
  { label: "Lavender", value: "var(--note-lavender-highlight)" },
];

export function noteCommand(editor: Editor) {
  return editor.chain().focus(undefined, { scrollIntoView: false });
}

function LinkControl({
  editor,
  trigger,
  targets,
}: {
  editor: Editor;
  trigger: RefObject<HTMLButtonElement | null>;
  targets: readonly NoteLinkTarget[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [address, setAddress] = useState("");
  const [error, setError] = useState(false);

  function open() {
    if (!editor.isEditable) return;
    setAddress(String(editor.getAttributes("link").href ?? ""));
    setError(false);
    dialog.current?.showModal();
  }

  function apply() {
    const href = noteLink(address);
    if (!href) {
      setError(true);
      return;
    }
    dialog.current?.close();
    if (!editor.isEditable) return;
    const command = noteCommand(editor);
    if (editor.state.selection.empty && !editor.isActive("link")) {
      command
        .insertContent({
          type: "text",
          text:
            targets.find(({ id }) => id === linkedNoteId(href))?.title ?? href,
          marks: [{ type: "link", attrs: { href } }],
        })
        .run();
    } else {
      command.extendMarkRange("link").setLink({ href }).run();
    }
  }

  return (
    <>
      <Button
        className="icon-button"
        ref={trigger}
        aria-label="Link"
        aria-haspopup="dialog"
        title="Link (Ctrl or ⌘ + Alt + K)"
        onClick={open}
      >
        <Link2 size={17} aria-hidden="true" />
      </Button>
      <dialog className="note-link-dialog" aria-label="Edit link" ref={dialog}>
        <form
          className="settings-content"
          onSubmit={(event) => {
            event.preventDefault();
            apply();
          }}
        >
          <h2>Edit link</h2>
          <label>
            Link address
            <Input
              value={address}
              onChange={(event) => {
                setAddress(event.target.value);
                setError(false);
              }}
              inputMode="url"
              spellCheck={false}
              placeholder="https://example.com"
              aria-invalid={error}
            />
          </label>
          {targets.length > 0 && (
            <label>
              Link to local note
              <select
                className="input"
                value={linkedNoteId(address.trim()) ?? ""}
                onChange={(event) => {
                  const target = targets.find(
                    ({ id }) => id === event.target.value,
                  );
                  if (target) {
                    setAddress(noteHref(target.id));
                    setError(false);
                  } else setAddress("");
                }}
              >
                <option value="">Choose a note</option>
                {targets.map(({ id, title }) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
          )}
          {error && (
            <p role="alert">
              Enter a complete http, https or mailto address, or choose a local
              note.
            </p>
          )}
          <div className="actions">
            {linkedNoteId(address.trim()) ? (
              <Link
                className="action secondary"
                to={address.trim()}
                onClick={() => dialog.current?.close()}
              >
                Open linked note
              </Link>
            ) : (
              noteLink(address) && (
                <a
                  className="action secondary"
                  href={noteLink(address) ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open link
                </a>
              )
            )}
            <Button type="submit" className="primary">
              Apply link
            </Button>
            <Button
              onClick={() => {
                dialog.current?.close();
                if (editor.isEditable)
                  noteCommand(editor).extendMarkRange("link").unsetLink().run();
              }}
            >
              Remove link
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
  );
}

export function NoteToolbar({
  editor,
  linkTrigger,
  linkTargets,
}: {
  editor: Editor;
  linkTrigger: RefObject<HTMLButtonElement | null>;
  linkTargets: readonly NoteLinkTarget[];
}) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      strike: editor.isActive("strike"),
      bullet: editor.isActive("bulletList"),
      ordered: editor.isActive("orderedList"),
      heading: editor.isActive("heading")
        ? editor.getAttributes("heading").level
        : 0,
      color: String(editor.getAttributes("textStyle").color ?? ""),
      highlight: String(editor.getAttributes("highlight").color ?? ""),
      undo: editor.can().undo(),
      redo: editor.can().redo(),
    }),
  });

  const buttons = [
    {
      label: "Bold",
      icon: Bold,
      pressed: active.bold,
      run: () => noteCommand(editor).toggleBold().run(),
    },
    {
      label: "Italic",
      icon: Italic,
      pressed: active.italic,
      run: () => noteCommand(editor).toggleItalic().run(),
    },
    {
      label: "Underline",
      icon: Underline,
      pressed: active.underline,
      run: () => noteCommand(editor).toggleUnderline().run(),
    },
    {
      label: "Strikethrough",
      icon: Strikethrough,
      pressed: active.strike,
      run: () => noteCommand(editor).toggleStrike().run(),
    },
    {
      label: "Bullet list",
      icon: List,
      pressed: active.bullet,
      run: () => noteCommand(editor).toggleBulletList().run(),
    },
    {
      label: "Numbered list",
      icon: ListOrdered,
      pressed: active.ordered,
      run: () => noteCommand(editor).toggleOrderedList().run(),
    },
    {
      label: "Undo",
      icon: Undo2,
      disabled: !active.undo,
      run: () => noteCommand(editor).undo().run(),
    },
    {
      label: "Redo",
      icon: Redo2,
      disabled: !active.redo,
      run: () => noteCommand(editor).redo().run(),
    },
  ];

  return (
    <div className="note-formatting" role="group" aria-label="Note formatting">
      <select
        className="input note-block-type"
        aria-label="Block style"
        value={String(active.heading)}
        onChange={(event) => {
          const value = event.target.value;
          if (value === "0") noteCommand(editor).setParagraph().run();
          else if (
            value === "1" ||
            value === "2" ||
            value === "3" ||
            value === "4" ||
            value === "5" ||
            value === "6"
          )
            noteCommand(editor)
              .setHeading({ level: Number(value) as 1 | 2 | 3 | 4 | 5 | 6 })
              .run();
        }}
      >
        <option value="0">Paragraph</option>
        <option value="1">Heading 1</option>
        <option value="2">Heading 2</option>
        <option value="3">Heading 3</option>
        <option value="4">Heading 4</option>
        <option value="5">Heading 5</option>
        <option value="6">Heading 6</option>
      </select>
      <div className="note-format-icons">
        {buttons.map(
          ({ label, icon: Icon, pressed, disabled: unavailable, run }) => (
            <Button
              key={label}
              className="icon-button"
              aria-label={label}
              aria-pressed={pressed}
              title={label}
              disabled={unavailable}
              onMouseDown={(event) => event.preventDefault()}
              onClick={run}
            >
              <Icon size={17} aria-hidden="true" />
            </Button>
          ),
        )}
        <LinkControl
          editor={editor}
          trigger={linkTrigger}
          targets={linkTargets}
        />
      </div>
      <select
        className="input"
        aria-label="Text color"
        value={
          textColors.some(({ value }) => value === active.color)
            ? active.color
            : "custom"
        }
        onChange={(event) => {
          const value = event.target.value;
          if (value) noteCommand(editor).setColor(value).run();
          else noteCommand(editor).unsetColor().run();
        }}
      >
        {!textColors.some(({ value }) => value === active.color) && (
          <option value="custom" disabled>
            Text: custom
          </option>
        )}
        {textColors.map(({ label, value }) => (
          <option key={label} value={value}>
            Text: {label}
          </option>
        ))}
      </select>
      <select
        className="input"
        aria-label="Text highlight"
        value={
          highlights.some(({ value }) => value === active.highlight)
            ? active.highlight
            : "custom"
        }
        onChange={(event) => {
          const value = event.target.value;
          if (value) noteCommand(editor).setHighlight({ color: value }).run();
          else noteCommand(editor).unsetHighlight().run();
        }}
      >
        {!highlights.some(({ value }) => value === active.highlight) && (
          <option value="custom" disabled>
            Highlight: custom
          </option>
        )}
        {highlights.map(({ label, value }) => (
          <option key={label} value={value}>
            Highlight: {label}
          </option>
        ))}
      </select>
    </div>
  );
}
