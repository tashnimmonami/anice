import type { JSONContent } from "@tiptap/core";
import { MarkdownManager } from "@tiptap/markdown";
import { DOMSerializer } from "@tiptap/pm/model";
import { Marked } from "marked";
import * as Y from "yjs";
import type { DocumentUpdate } from "../../domain/workspace";
import {
  documentFormat,
  hasCompatibleBody,
  initializeBody,
  noteExtensions,
  parseNoteHtml,
  prepareNotePaste,
  projectNoteBody,
} from "./noteSchema";

const manager = new MarkdownManager({
  extensions: noteExtensions,
  markedOptions: { gfm: true },
});
const markdownParser = new Marked();
const maxTextSize = 2 * 1024 * 1024;

export function downloadPortable(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export type StagedNote = {
  title: string;
  text: string;
  document: Uint8Array;
  warnings: string[];
};

export async function stageTextNote(file: File): Promise<StagedNote> {
  if (file.size > maxTextSize)
    throw new Error("Choose a Markdown or HTML file up to 2 MiB.");
  const source = new TextDecoder("utf-8", { fatal: true }).decode(
    await file.arrayBuffer(),
  );
  const isHtml = /\.html?$/i.test(file.name);
  if (!isHtml && !/\.(?:md|markdown)$/i.test(file.name))
    throw new Error("Choose a Markdown or HTML file.");
  const parsed = isHtml
    ? source
    : markdownParser.parse(source, { async: false, gfm: true });
  const warnings: string[] = [];
  if (
    /<(?:script|style|iframe|img|video|audio|embed|object|svg|math|form|link)\b|\bon\w+\s*=|\b(?:javascript|data):/i.test(
      parsed,
    )
  )
    warnings.push(
      "Active content, unsafe links, and embedded media are removed.",
    );
  if (
    /<(?:section|article|footer|header|figure|span|div)\b|\bstyle\s*=/i.test(
      parsed,
    )
  )
    warnings.push(
      "Layout and unsupported styling are simplified to note blocks.",
    );
  const element = document.createElement("div");
  // Use a detached, inert template as the destination for sanitized markup.
  const template = document.createElement("template");
  template.innerHTML = prepareNotePaste(parsed);
  element.append(template.content);
  for (const box of element.querySelectorAll<HTMLInputElement>(
    "li > input[type='checkbox']",
  )) {
    const item = box.parentElement;
    if (item?.parentElement?.tagName !== "UL") continue;
    item.parentElement.dataset.type = "taskList";
    item.dataset.type = "taskItem";
    item.dataset.checked = String(box.hasAttribute("checked"));
    box.remove();
  }
  for (const block of element.querySelectorAll("pre > code")) {
    const language = block.getAttribute("class");
    const marker =
      language === "language-math" || language === "language-latex"
        ? "data-note-equation"
        : language === "language-mermaid"
          ? "data-note-diagram"
          : undefined;
    if (marker) {
      block.parentElement!.setAttribute(marker, "");
      block.parentElement!.textContent = (block.textContent ?? "").replace(
        /\n$/,
        "",
      );
    }
  }
  const heading =
    element.querySelector("[data-note-title]") ??
    (!isHtml && element.firstElementChild?.matches("h1")
      ? element.firstElementChild
      : null);
  const titleMatch = isHtml
    ? /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(source)?.[1]
    : undefined;
  const safeTitle = document.createElement("template");
  safeTitle.innerHTML = prepareNotePaste(titleMatch ?? "");
  const title = (
    heading?.textContent?.trim() ||
    safeTitle.content.textContent?.trim() ||
    file.name.replace(/\.(?:md|markdown|html?)$/i, "").trim() ||
    "Imported note"
  ).slice(0, 400);
  heading?.remove();
  const body = parseNoteHtml(element);
  body.check();
  const doc = new Y.Doc();
  try {
    initializeBody(doc, body.toJSON().content ?? [{ type: "paragraph" }]);
    const metadata = doc.getMap("metadata");
    metadata.set("title", title);
    metadata.set("formatVersion", documentFormat);
    if (!hasCompatibleBody(doc))
      throw new Error("The document contains unsupported note content.");
    return {
      title,
      text: body.textBetween(0, body.content.size, "\n").slice(0, 950),
      document: Y.encodeStateAsUpdate(doc),
      warnings,
    };
  } finally {
    doc.destroy();
  }
}

function markdownBody(body: JSONContent) {
  const warnings = new Set<string>();
  type Content = NonNullable<JSONContent["content"]>;
  function portable(node: JSONContent): Content {
    const children = node.content?.flatMap(portable);
    const marks = node.marks?.filter(({ type }) => {
      const supported = ["bold", "italic", "strike", "code", "link"].includes(
        type,
      );
      if (!supported)
        warnings.add("Underline, highlights, and text colors are omitted.");
      return supported;
    });
    switch (node.type) {
      case "noteReference":
        warnings.add(
          "Note references keep their label as text. Use a workspace backup to preserve stable links.",
        );
        return [
          { type: "text", text: "[[" + String(node.attrs?.label ?? "") + "]]" },
        ];
      case "noteEquation":
      case "noteDiagram":
        warnings.add("Equations and diagrams are exported as source code.");
        return [
          {
            type: "codeBlock",
            attrs: {
              language: node.type === "noteEquation" ? "math" : "mermaid",
            },
            content: node.attrs?.source
              ? [{ type: "text", text: String(node.attrs.source) }]
              : [],
          },
        ];
      case "callout":
        warnings.add("Callouts become block quotes.");
        return [{ type: "blockquote", content: children }];
      case "details":
        warnings.add("Collapsible sections are expanded into ordinary text.");
        return children ?? [];
      case "detailsContent":
        return children ?? [];
      case "detailsSummary":
        return [{ type: "paragraph", content: children }];
      case "table": {
        const rich = node.content?.some((row) =>
          row.content?.some(
            (cell) =>
              Number(cell.attrs?.colspan ?? 1) > 1 ||
              Number(cell.attrs?.rowspan ?? 1) > 1 ||
              cell.attrs?.colwidth ||
              cell.content?.length !== 1 ||
              cell.content?.[0]?.type !== "paragraph",
          ),
        );
        if (rich) {
          warnings.add(
            "Tables with merged, sized, or complex cells are exported as paragraphs in row order.",
          );
          return (
            children?.flatMap(
              (row) => row.content?.flatMap((cell) => cell.content ?? []) ?? [],
            ) ?? []
          );
        }
        return [{ ...node, content: children }];
      }
      default:
        return [
          {
            ...node,
            ...(children && { content: children }),
            ...(marks && { marks }),
          },
        ];
    }
  }
  return {
    body: { type: "doc", content: body.content?.flatMap(portable) },
    warnings: [...warnings],
  };
}

const htmlStyles = `
  :root { color-scheme: light; font: 16px/1.5 system-ui, sans-serif; color: #161616; }
  body { margin: 2rem auto; padding: 0 1rem; max-width: 52rem; overflow-wrap: anywhere; }
  table { width: 100%; border-collapse: collapse; }
  td, th { border: 1px solid #777; padding: .4rem; text-align: start; }
  pre { white-space: pre-wrap; background: #eee; padding: .6rem; }
  blockquote, aside { border-inline-start: .2rem solid #777; padding-inline-start: 1rem; }
  @page { margin: 16mm; }
  @media print { body { margin: 0; padding: 0; max-width: none; } h1, h2, h3, summary { break-after: avoid; } }
`;
function htmlPage(title: string, body: string) {
  const escape = document.createElement("span");
  escape.textContent = title;
  return (
    '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\">" +
    "<title>" +
    escape.innerHTML +
    "</title><style>" +
    htmlStyles +
    "</style></head><body><h1 data-note-title>" +
    escape.innerHTML +
    "</h1><main>" +
    body +
    "</main></body></html>"
  );
}

export function prepareNoteExport(
  updates: readonly DocumentUpdate[],
  snapshot?: Uint8Array,
) {
  const doc = new Y.Doc();
  try {
    if (snapshot) Y.applyUpdate(doc, snapshot);
    for (const { bytes } of updates) Y.applyUpdate(doc, bytes);
    const body = projectNoteBody(doc);
    const rawTitle = doc.getMap("metadata").get("title");
    const title =
      typeof rawTitle === "string" && rawTitle.trim()
        ? rawTitle.trim()
        : "Untitled note";
    const base =
      title
        .replace(/[^\p{L}\p{N} _-]/gu, "-")
        .trim()
        .slice(0, 100) || "note";
    const portable = markdownBody(body.toJSON());
    const disclosure = portable.warnings.length
      ? "<!-- Markdown export limitations: " +
        portable.warnings.join(" ") +
        " -->\n\n"
      : "";
    const markdown =
      "# " +
      title.replace(/\s+/g, " ").replace(/[\\#*_[\]<>]/g, "\\$&") +
      "\n\n" +
      disclosure +
      manager.serialize(portable.body) +
      "\n";
    const wrapper = document.createElement("template");
    wrapper.content.append(
      DOMSerializer.fromSchema(body.type.schema).serializeFragment(
        body.content,
      ),
    );
    const html = prepareNotePaste(wrapper.innerHTML);
    const printable = document.createElement("template");
    printable.innerHTML = html;
    for (const detail of printable.content.querySelectorAll("details"))
      detail.open = true;
    return {
      base,
      markdown,
      warnings: portable.warnings,
      html: htmlPage(title, html),
      printable: htmlPage(title, printable.innerHTML),
    };
  } finally {
    doc.destroy();
  }
}

export function printPortableNote(html: string) {
  const frame = document.createElement("iframe");
  frame.title = "Note print document";
  frame.className = "portable-print-frame";
  frame.sandbox.add("allow-same-origin", "allow-modals");
  frame.srcdoc = html;
  frame.addEventListener(
    "load",
    () => {
      const target = frame.contentWindow;
      if (!target) {
        frame.remove();
        return;
      }
      target.addEventListener("afterprint", () => frame.remove(), {
        once: true,
      });
      target.focus();
      target.print();
    },
    { once: true },
  );
  document.querySelector(".portable-print-frame")?.remove();
  document.body.append(frame);
}
