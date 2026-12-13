import * as Y from "yjs";

export const noteBody = "body";

function writtenText(fragment: Y.XmlFragment): string {
  return fragment
    .toArray()
    .map((node) => {
      if (node instanceof Y.XmlText) {
        const delta: { insert?: unknown }[] = node.toDelta();
        return delta
          .map(({ insert }) => (typeof insert === "string" ? insert : ""))
          .join("");
      }
      return node instanceof Y.XmlElement ? writtenText(node) : "";
    })
    .join(" ")
    .replace(/\s/g, "");
}

export function hasWrittenChange(
  history: readonly Uint8Array[],
  change: Uint8Array,
) {
  const document = new Y.Doc();
  try {
    for (const update of history) Y.applyUpdate(document, update);
    const body = document.getXmlFragment(noteBody);
    const before = writtenText(body);
    Y.applyUpdate(document, change);
    const after = writtenText(body);
    return before !== after && Math.max(before.length, after.length) >= 3;
  } finally {
    document.destroy();
  }
}
