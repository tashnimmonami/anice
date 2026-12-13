import DOMPurify from "dompurify";
import mermaid from "mermaid";

mermaid.initialize({
  startOnLoad: false,
  securityLevel: "sandbox",
  htmlLabels: false,
  suppressErrorRendering: true,
  maxTextSize: 12000,
  maxEdges: 100,
  theme: "neutral",
});

const supported =
  /^(?:flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|pie)(?:\s|$)/;

export async function renderMermaid(source: string) {
  const text = source.trim();
  if (!supported.test(text)) {
    throw new Error(
      "Use a flowchart, sequence, class, state, ER or pie diagram.",
    );
  }
  if (
    text.length > 12000 ||
    /%%\s*\{|^\s*---\s*$|<\/?[a-z!]|\b(?:click|href|classdef|linkstyle|style|img|icon)\s*(?:[:=]|\s)/im.test(
      text,
    )
  ) {
    throw new Error(
      "Diagram settings, custom styles, links and embedded media cannot be previewed.",
    );
  }

  try {
    const { svg } = await mermaid.render(
      "diagram-" + crypto.randomUUID(),
      text,
    );
    const fragment = document.createElement("template");
    fragment.innerHTML = svg;
    const encoded = fragment.content
      .querySelector("iframe")
      ?.getAttribute("src");
    const payload = /^data:text\/html(?:;charset=utf-8)?;base64,(.+)$/i.exec(
      encoded ?? "",
    )?.[1];
    if (!payload) throw new Error("Missing sandbox output.");
    fragment.innerHTML = new TextDecoder().decode(
      Uint8Array.from(atob(payload), (char) => char.charCodeAt(0)),
    );
    const image = fragment.content.querySelector("svg");
    if (!image) throw new Error("The renderer returned no SVG.");
    return DOMPurify.sanitize(image.outerHTML, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ["foreignObject", "script", "a", "image", "animate", "set"],
      FORBID_ATTR: ["href", "xlink:href"],
    });
  } catch {
    throw new Error(
      "The diagram could not be rendered. Check the Mermaid syntax.",
    );
  }
}
