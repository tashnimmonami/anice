import { noteBody } from "../../domain/noteActivity";
import { getSchema, type JSONContent } from "@tiptap/core";
import { prosemirrorJSONToYXmlFragment } from "@tiptap/y-tiptap";
import CodeBlockLowlight from "@tiptap/extension-code-block-lowlight";
import {
  Details,
  DetailsContent,
  DetailsSummary,
} from "@tiptap/extension-details";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { TableKit } from "@tiptap/extension-table";
import DOMPurify from "dompurify";
import { common, createLowlight } from "lowlight";
import { Callout, NoteDiagram, NoteEquation } from "./sourceBlocks";
import Highlight from "@tiptap/extension-highlight";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { DOMParser as ProseMirrorDOMParser } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import * as Y from "yjs";

import { NoteReference } from "./NoteReference";
import { linkedNoteId, noteHref } from "./organization";

export { noteBody };
export const documentFormat = 3;

export function noteLink(value: string) {
  if (linkedNoteId(value.trim())) return value.trim();
  try {
    const url = new URL(value.trim());
    if (
      typeof window !== "undefined" &&
      url.origin === window.location.origin &&
      url.pathname === "/notes"
    ) {
      const id = linkedNoteId(
        "/notes?note=" + (url.searchParams.get("note") ?? ""),
      );
      if (id) return noteHref(id);
    }
    if (["https:", "http:", "mailto:"].includes(url.protocol)) return url.href;
  } catch {
    // An incomplete or relative address has no destination in a local note.
  }
  return null;
}

export const noteCodeLanguages = Object.keys(common);
const safeColor =
  /^(?:#[a-f0-9]{3,8}|[a-z]+|(?:rgb|rgba|hsl|hsla|oklab|oklch|lab|lch)\([a-z0-9,.%/ +-]+\)|var\(--note-(?:berry|ocean|pine|amber-highlight|mint-highlight|lavender-highlight)\))$/i;

export const noteExtensions = [
  StarterKit.configure({
    undoRedo: false,
    codeBlock: false,
    link: {
      autolink: false,
      openOnClick: false,
      isAllowedUri: (url, context) =>
        context.defaultValidate(url) && Boolean(noteLink(url)),
    },
  }),
  TextStyle,
  Color,
  Highlight.configure({ multicolor: true }),
  CodeBlockLowlight.configure({
    lowlight: createLowlight(common),
    defaultLanguage: null,
  }),
  TaskList,
  TaskItem.configure({
    nested: true,
    HTMLAttributes: { "data-type": "taskItem" },
  }),
  TableKit.configure({ table: { renderWrapper: true } }),
  Details.configure({
    persist: true,
    openWithoutDelay: true,
    renderToggleButton: ({ element, isOpen }) => {
      element.setAttribute(
        "aria-label",
        isOpen ? "Collapse details content" : "Expand details content",
      );
      element.setAttribute("aria-expanded", String(isOpen));
    },
  }),
  DetailsSummary,
  DetailsContent,
  Callout,
  NoteEquation,
  NoteDiagram,
  NoteReference,
];

const schema = getSchema(noteExtensions);

export function initializeBody(doc: Y.Doc, content: JSONContent[]) {
  prosemirrorJSONToYXmlFragment(
    schema,
    { type: "doc", content },
    doc.getXmlFragment(noteBody),
  );
}

function checkAttributes(
  attributes: unknown,
  available: object | undefined,
): asserts attributes is Record<string, unknown> | null | undefined {
  if (attributes == null) return;
  if (
    typeof attributes !== "object" ||
    Array.isArray(attributes) ||
    Object.keys(attributes).some(
      (name) => !Object.hasOwn(available ?? {}, name),
    )
  )
    throw new RangeError("Unsupported content attributes");
}

function projectChildren(parent: Y.XmlFragment): ProseMirrorNode[] {
  const nodes: ProseMirrorNode[] = [];
  for (const child of parent.toArray()) {
    if (child instanceof Y.XmlElement) {
      const type = schema.nodes[child.nodeName];
      if (!type || type === schema.topNodeType)
        throw new RangeError("Unsupported block");
      const attrs = child.getAttributes();
      checkAttributes(attrs, type.spec.attrs);
      nodes.push(type.createChecked(attrs, projectChildren(child)));
    } else if (child instanceof Y.XmlText) {
      const deltas: {
        insert: unknown;
        attributes?: Record<string, unknown>;
      }[] = child.toDelta();
      for (const { insert, attributes } of deltas) {
        if (typeof insert !== "string")
          throw new RangeError("Unsupported inline content");
        const marks = Object.entries(attributes ?? {}).map(
          ([encodedName, attrs]) => {
            // y-tiptap appends an eight-character hash to overlapping marks.
            const name = encodedName.replace(/--[a-zA-Z0-9+/=]{8}$/, "");
            const type = schema.marks[name];
            if (!type) throw new RangeError("Unsupported mark");
            checkAttributes(attrs, type.spec.attrs);
            if (
              (name === "textStyle" || name === "highlight") &&
              attrs?.color != null &&
              (typeof attrs.color !== "string" || !safeColor.test(attrs.color))
            ) {
              throw new RangeError("Unsupported text color");
            }
            if (
              name === "link" &&
              attrs?.href &&
              (typeof attrs.href !== "string" || !noteLink(attrs.href))
            ) {
              throw new RangeError("Unsupported link protocol");
            }
            return type.create(attrs);
          },
        );
        if (insert.length) nodes.push(schema.text(insert, marks));
      }
    } else {
      throw new RangeError("Unsupported shared content");
    }
  }
  return nodes;
}

export function hasCompatibleBody(doc: Y.Doc) {
  try {
    const version = doc.getMap("metadata").get("formatVersion");
    if (
      version !== undefined &&
      version !== 1 &&
      version !== 2 &&
      version !== documentFormat
    )
      return false;
    const nodes = projectChildren(doc.getXmlFragment(noteBody));
    if (nodes.length) schema.topNodeType.createChecked(null, nodes).check();
    return true;
  } catch {
    return false;
  }
}

export function projectNoteBody(doc: Y.Doc) {
  if (!hasCompatibleBody(doc))
    throw new Error(
      "This note needs a compatible editor for this export. Use the note file or workspace backup to preserve its data.",
    );
  return schema.topNodeType.createChecked(
    null,
    projectChildren(doc.getXmlFragment(noteBody)),
  );
}

export function parseNoteHtml(element: HTMLElement) {
  return ProseMirrorDOMParser.fromSchema(schema).parse(element);
}

export function compatibilityText(doc: Y.Doc) {
  const lines: string[] = [];
  function visit(parent: Y.XmlFragment) {
    for (const child of parent.toArray()) {
      if (child instanceof Y.XmlElement) {
        if (child.nodeName === "noteReference")
          lines.push("[[" + String(child.getAttribute("label") ?? "") + "]]");
        else visit(child);
      } else if (child instanceof Y.XmlText) {
        const deltas: { insert: unknown }[] = child.toDelta();
        lines.push(
          deltas
            .map(({ insert }) =>
              typeof insert === "string" ? insert : "[Embedded content]",
            )
            .join(""),
        );
      }
    }
  }
  visit(doc.getXmlFragment(noteBody));
  return lines.join("\n");
}

export function prepareNotePaste(html: string) {
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: [
      "script",
      "style",
      "link",
      "iframe",
      "object",
      "embed",
      "img",
      "picture",
      "audio",
      "video",
      "form",
      "svg",
      "math",
    ],
    FORBID_ATTR: ["src", "srcset", "ping", "target"],
    ADD_TAGS: ["details", "summary", "mark"],
    RETURN_DOM_FRAGMENT: true,
  });
  const result = document.createElement("template");
  if (!clean) return "";
  result.content.append(clean);
  for (const element of result.content.querySelectorAll<HTMLElement>(
    "[style]",
  )) {
    const styles = element.style;
    const color = styles.color;
    const backgroundColor = styles.backgroundColor;
    const weight = styles.fontWeight;
    const fontStyle = styles.fontStyle;
    const decoration = styles.textDecorationLine || styles.textDecoration;
    element.removeAttribute("style");
    if (safeColor.test(color)) styles.color = color;
    if (safeColor.test(backgroundColor))
      styles.backgroundColor = backgroundColor;
    if (/^(?:bold|[1-9]00)$/.test(weight)) styles.fontWeight = weight;
    if (/^(?:italic|oblique)$/.test(fontStyle)) styles.fontStyle = fontStyle;
    if (
      /^(?:underline|line-through)(?: (?:underline|line-through))?$/.test(
        decoration,
      )
    )
      styles.textDecorationLine = decoration;
  }
  for (const mark of result.content.querySelectorAll("mark[data-color]")) {
    if (!safeColor.test(mark.getAttribute("data-color") ?? ""))
      mark.removeAttribute("data-color");
  }
  for (const section of result.content.querySelectorAll("details")) {
    if (section.querySelector(':scope > div[data-type="detailsContent"]'))
      continue;
    const summary = section.querySelector(":scope > summary");
    if (!summary) continue;
    const body = document.createElement("div");
    body.dataset.type = "detailsContent";
    for (const child of Array.from(section.childNodes)) {
      if (child !== summary) body.append(child);
    }
    section.append(body);
  }
  for (const anchor of result.content.querySelectorAll("a[href]")) {
    const href = noteLink(anchor.getAttribute("href") ?? "");
    if (href) anchor.setAttribute("href", href);
    else anchor.removeAttribute("href");
  }
  return result.innerHTML;
}
