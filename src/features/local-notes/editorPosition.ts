import type { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import {
  absolutePositionToRelativePosition,
  relativePositionToAbsolutePosition,
  ySyncPluginKey,
} from "@tiptap/y-tiptap";
import * as Y from "yjs";
import type { NoteRef } from "../../domain/workspace";
import { noteTabKey, readTabState, writeTabState } from "./tabState";

export function preserveEditorPosition(
  editor: Editor,
  ref: NoteRef,
  split: boolean,
) {
  const pane = split
    ? editor.view.dom.closest<HTMLElement>("[data-note-scroll]")
    : null;
  const scroller = pane ?? window;
  const key = noteTabKey(ref, "position");
  const saved = readTabState(key);
  if (saved && typeof saved === "object") {
    try {
      const sync = ySyncPluginKey.getState(editor.state);
      if (sync && "anchor" in saved && "head" in saved) {
        const resolve = (value: unknown) =>
          relativePositionToAbsolutePosition(
            sync.doc,
            sync.type,
            Y.createRelativePositionFromJSON(value),
            sync.binding.mapping,
          );
        const anchor = resolve(saved.anchor);
        const head = resolve(saved.head);
        if (anchor !== null && head !== null) {
          const { doc } = editor.state;
          editor.view.dispatch(
            editor.state.tr.setSelection(
              TextSelection.between(doc.resolve(anchor), doc.resolve(head)),
            ),
          );
        }
      }
    } catch {
      // Positions are derived UI state and may outlive their content.
    }
    if (
      "focused" in saved &&
      saved.focused === true &&
      editor.isEditable &&
      !split
    )
      editor.view.focus();
    if (
      "scroll" in saved &&
      typeof saved.scroll === "number" &&
      Number.isFinite(saved.scroll)
    ) {
      scroller.scrollTo(0, saved.scroll);
    }
  }

  let frame: number | undefined;
  function save() {
    if (editor.isDestroyed) return;
    try {
      const { state } = editor;
      const sync = ySyncPluginKey.getState(state);
      if (!sync) return;
      const position = (offset: number) =>
        absolutePositionToRelativePosition(
          offset,
          sync.type,
          sync.binding.mapping,
        );
      writeTabState(key, {
        anchor: position(state.selection.anchor),
        head: position(state.selection.head),
        scroll: pane?.scrollTop ?? window.scrollY,
        focused: editor.view.hasFocus(),
      });
    } catch {
      // The editor may be in the middle of applying a document change.
    }
  }
  function schedule() {
    if (frame !== undefined) return;
    frame = window.requestAnimationFrame(() => {
      frame = undefined;
      save();
    });
  }
  editor.on("selectionUpdate", schedule);
  scroller.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("pagehide", save);
  return () => {
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    save();
    editor.off("selectionUpdate", schedule);
    scroller.removeEventListener("scroll", schedule);
    window.removeEventListener("pagehide", save);
  };
}
