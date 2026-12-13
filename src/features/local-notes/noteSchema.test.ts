import { expect, test } from "vitest";
import * as Y from "yjs";
import { documentFormat, hasCompatibleBody, noteBody } from "./noteSchema";

test("schema checking keeps unknown blocks, attributes, marks and future versions intact", () => {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment(noteBody);
  const paragraph = new Y.XmlElement("paragraph");
  const text = new Y.XmlText();
  fragment.insert(0, [paragraph]);
  paragraph.insert(0, [text]);
  text.insert(0, "Keep every byte", { bold: {} });
  expect(hasCompatibleBody(doc)).toBe(true);

  function checkWithoutMutation() {
    const before = Y.encodeStateAsUpdate(doc);
    expect(hasCompatibleBody(doc)).toBe(false);
    expect(Y.encodeStateAsUpdate(doc)).toEqual(before);
  }

  paragraph.setAttribute("unknownAttribute", "retain");
  checkWithoutMutation();
  paragraph.removeAttribute("unknownAttribute");

  text.format(0, text.length, {
    "futureMark--012abc+/": { detail: "preserve" },
  });
  checkWithoutMutation();
  text.format(0, text.length, { "futureMark--012abc+/": null });

  const unknown = new Y.XmlElement("futureBlock");
  fragment.insert(1, [unknown]);
  checkWithoutMutation();
  fragment.delete(1, 1);

  doc.getMap("metadata").set("formatVersion", documentFormat + 1);
  checkWithoutMutation();
  doc.destroy();
});
