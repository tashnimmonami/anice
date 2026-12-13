import * as Y from "yjs";
import type { DocumentUpdate } from "../../domain/workspace";
import { documentFormat, hasCompatibleBody, noteBody } from "./noteSchema";

function withDocument<T>(
  updates: readonly Uint8Array[],
  read: (doc: Y.Doc) => T,
) {
  const doc = new Y.Doc();
  try {
    for (const bytes of updates) Y.applyUpdate(doc, bytes);
    return read(doc);
  } finally {
    doc.destroy();
  }
}

export function captureVersion(updates: readonly DocumentUpdate[]) {
  return withDocument(
    updates.map(({ bytes }) => bytes),
    Y.encodeStateAsUpdate,
  );
}

export function restoreVersion(
  updates: readonly DocumentUpdate[],
  source: Uint8Array,
) {
  return withDocument(
    updates.map(({ bytes }) => bytes),
    (current) =>
      withDocument([source], (historical) => {
        if (![current, historical].every(hasCompatibleBody))
          throw new Error(
            "This version needs a compatible editor before it can be restored.",
          );
        const before = Y.encodeStateAsUpdate(current);
        const baseline = Y.encodeStateVector(current);
        const body = current.getXmlFragment(noteBody);
        const content = historical
          .getXmlFragment(noteBody)
          .toArray()
          .map((node) => {
            if (node instanceof Y.XmlHook)
              throw new Error("Unsupported version content.");
            return node.clone();
          });
        current.transact(() => {
          body.delete(0, body.length);
          body.insert(0, content);
          const metadata = current.getMap("metadata");
          const title = historical.getMap("metadata").get("title");
          if (typeof title === "string") metadata.set("title", title);
          else metadata.delete("title");
          metadata.set("formatVersion", documentFormat);
        });
        if (!hasCompatibleBody(current))
          throw new Error("The version could not be restored safely.");
        return {
          before,
          change: Y.encodeStateAsUpdate(current, baseline),
          after: Y.encodeStateAsUpdate(current),
        };
      }),
  );
}

export function describeVersion(doc: Y.Doc) {
  function render(node: Y.XmlFragment | Y.XmlText | Y.XmlHook): string {
    if (node instanceof Y.XmlHook) return "[Embedded content]";
    if (node instanceof Y.XmlText) {
      const delta: { insert: unknown }[] = node.toDelta();
      return delta
        .map(({ insert }) =>
          typeof insert === "string" ? insert : "[Embedded content]",
        )
        .join("");
    }

    const children = node.toArray().map((child) => render(child));
    if (!(node instanceof Y.XmlElement)) return children.join("\n");
    switch (node.nodeName) {
      case "noteReference":
        return "[[" + String(node.getAttribute("label") ?? "") + "]]";
      case "noteEquation":
        return "Equation: " + String(node.getAttribute("source") ?? "");
      case "noteDiagram":
        return "Diagram: " + String(node.getAttribute("source") ?? "");
      case "hardBreak":
      case "horizontalRule":
        return node.nodeName === "hardBreak" ? "\n" : "────";
      case "heading":
        return (
          "#".repeat(
            Math.max(1, Math.min(6, Number(node.getAttribute("level")) || 1)),
          ) +
          " " +
          children.join("")
        );
      case "taskItem":
        return (
          (node.getAttribute("checked") ? "☑ " : "☐ ") + children.join("\n")
        );
      case "listItem":
        return "• " + children.join("\n");
      case "tableRow":
        return children.join(" | ");
      case "paragraph":
      case "codeBlock":
      case "detailsSummary":
        return children.join("");
      default:
        return children.join("\n");
    }
  }
  const body = doc.getXmlFragment(noteBody);
  const title = doc.getMap("metadata").get("title");
  return {
    title: typeof title === "string" && title.trim() ? title : "Untitled note",
    text: render(body),
    structure: body.toString(),
    compatible: hasCompatibleBody(doc),
  };
}

export function previewVersion(bytes: Uint8Array) {
  return withDocument([bytes], describeVersion);
}

export function changedLines(before: string, after: string) {
  const left = before.split("\n");
  const right = after.split("\n");
  let start = 0;
  let end = 0;
  while (
    start < Math.min(left.length, right.length) &&
    left[start] === right[start]
  )
    start++;
  while (
    end < Math.min(left.length, right.length) - start &&
    left[left.length - end - 1] === right[right.length - end - 1]
  )
    end++;
  const removed = left.slice(start, left.length - end);
  const added = right.slice(start, right.length - end);
  // Bound the comparison work for long revisions after stripping shared edges.
  if (
    !removed.length ||
    !added.length ||
    removed.length * added.length > 160_000
  )
    return { removed, added };
  const columns = added.length + 1;
  const lengths = new Uint32Array((removed.length + 1) * columns);
  for (let i = removed.length - 1; i >= 0; i--) {
    for (let j = added.length - 1; j >= 0; j--) {
      lengths[i * columns + j] =
        removed[i] === added[j]
          ? 1 + lengths[(i + 1) * columns + j + 1]!
          : Math.max(
              lengths[(i + 1) * columns + j]!,
              lengths[i * columns + j + 1]!,
            );
    }
  }
  let i = 0;
  let j = 0;
  const onlyBefore: string[] = [];
  const onlyAfter: string[] = [];
  while (i < removed.length && j < added.length) {
    if (removed[i] === added[j]) {
      i++;
      j++;
    } else if (
      lengths[(i + 1) * columns + j]! >= lengths[i * columns + j + 1]!
    ) {
      onlyBefore.push(removed[i++]!);
    } else {
      onlyAfter.push(added[j++]!);
    }
  }
  return {
    removed: [...onlyBefore, ...removed.slice(i)],
    added: [...onlyAfter, ...added.slice(j)],
  };
}
