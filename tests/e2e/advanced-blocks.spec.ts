import { expect, test, type Page } from "./workspace-fixture";
import * as Y from "yjs";

const noteBody = (page: Page) =>
  page.getByRole("textbox", { name: "Note body", exact: true });
const editor = (page: Page) => page.locator(".local-note-body .tiptap");
const saved = (page: Page) =>
  page.getByText("Saved on device", { exact: true });

async function create(page: Page, title: string) {
  await page.getByRole("button", { name: "New note" }).click();
  const input = page.getByRole("textbox", { name: "Note title", exact: true });
  await expect(input).toHaveValue("Untitled note");
  await input.fill(title);
  await expect(saved(page)).toBeVisible();
}

async function paste(
  page: Page,
  data: string,
  format: "text/html" | "text/plain" = "text/html",
) {
  await noteBody(page).evaluate(
    (element, { data, format }) => {
      (element as HTMLElement).focus();
      const clipboardData = new DataTransfer();
      clipboardData.setData(format, data);
      element.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData,
        }),
      );
    },
    { data, format },
  );
}

async function insert(page: Page, name: string) {
  await page.getByText("Insert block", { exact: true }).click();
  await page.getByRole("button", { name, exact: true }).click();
}

async function savedNoteFile(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(window, "showSaveFilePicker", {
      configurable: true,
      value: undefined,
    });
  });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Save note file" }).click(),
  ]);
  const reader = await download.createReadStream();
  const chunks: Uint8Array[] = [];
  for await (const chunk of reader!) chunks.push(chunk);
  const doc = new Y.Doc();
  Y.applyUpdate(doc, Buffer.concat(chunks));
  return doc;
}

test("keyboard slash commands create editable checklists and tables, and rich blocks persist", async ({
  page,
}) => {
  await page.goto("/notes");
  await create(page, "Rich blocks");
  await noteBody(page).press("/");
  const menu = page.getByRole("list", { name: "Block commands" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("button", { name: "Checklist" })).toHaveAttribute(
    "aria-current",
    "true",
  );
  await page.keyboard.press("Enter");
  const checkbox = editor(page).getByRole("checkbox");
  await expect(checkbox).not.toBeChecked();
  await page.keyboard.insertText("Remember the batteries");
  const checkedItem = editor(page).locator('[data-type="taskItem"]');
  await checkbox.focus();
  await checkbox.press("Space");
  await expect(checkedItem).toHaveAttribute("data-checked", "true");

  await noteBody(page).press("Control+End");
  await page.keyboard.type("/table");
  await expect(menu.getByRole("button", { name: "Table" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(editor(page).locator("table")).toBeVisible();
  await expect(editor(page).locator("tr")).toHaveCount(3);
  await editor(page).locator("td").first().click();
  await page.keyboard.insertText("First cell");
  await page.getByText("Table options", { exact: true }).click();
  await page.getByRole("button", { name: "Add row" }).click();
  await expect(editor(page).locator("tr")).toHaveCount(4);

  await noteBody(page).press("Control+End");
  await paste(
    page,
    '<aside data-note-callout><p>Remember the launch</p></aside><blockquote><p>Take notes</p></blockquote><hr><details open><summary>Planning</summary><div data-type="detailsContent"><p>Keep the plan</p></div></details>',
  );
  await expect(editor(page).locator("[data-note-callout]")).toHaveText(
    "Remember the launch",
  );
  await expect(editor(page).locator("blockquote")).toHaveText("Take notes");
  await expect(editor(page).locator("hr")).toHaveCount(1);
  await expect(editor(page).getByText("Keep the plan")).toBeVisible();
  await editor(page)
    .getByRole("button", { name: "Collapse details content" })
    .press("Space");
  await expect(editor(page).getByText("Keep the plan")).toBeHidden();
  await expect(saved(page)).toBeVisible();

  await page.reload();
  await expect(editor(page).getByRole("checkbox")).toBeChecked();
  await expect(editor(page).locator("td").first()).toHaveText("First cell");
  await expect(editor(page).locator("[data-note-callout]")).toHaveText(
    "Remember the launch",
  );
  await expect(editor(page).locator("blockquote")).toHaveText("Take notes");
  await expect(editor(page).locator("hr")).toHaveCount(1);
  await expect(editor(page).getByText("Keep the plan")).toBeHidden();
  await editor(page)
    .getByRole("button", { name: "Expand details content" })
    .press("Enter");
  await expect(editor(page).getByText("Keep the plan")).toBeVisible();
  await expect(saved(page)).toBeVisible();
  const note = await savedNoteFile(page);
  const blocks = note
    .getXmlFragment("body")
    .toArray()
    .filter((node): node is Y.XmlElement => node instanceof Y.XmlElement);
  expect(blocks.map((node) => node.nodeName)).toEqual(
    expect.arrayContaining([
      "taskList",
      "table",
      "callout",
      "blockquote",
      "horizontalRule",
      "details",
    ]),
  );
  expect(
    blocks.find(({ nodeName }) => nodeName === "details")?.getAttribute("open"),
  ).toBe(true);
  expect(
    (
      blocks
        .find(({ nodeName }) => nodeName === "taskList")
        ?.get(0) as Y.XmlElement
    ).getAttribute("checked"),
  ).toBe(true);
  note.destroy();
});

test("blocks can be moved by keyboard or drag, then undone and redone", async ({
  page,
}) => {
  await page.goto("/notes");
  await create(page, "Blocks to reorder");
  const orderedBlocks = editor(page)
    .locator(":scope > *")
    .filter({ hasText: /\S/ });
  await paste(
    page,
    "<p>First block</p><blockquote><p>Quote block</p></blockquote><p>Last block</p>",
  );
  await expect(orderedBlocks).toHaveText([
    "First block",
    "Quote block",
    "Last block",
  ]);
  await page.getByText("Reorder blocks", { exact: true }).click();
  const list = page.locator(".note-block-order");
  await page
    .getByRole("button", { name: "Move block 2 up", exact: true })
    .press("Enter");
  await expect(orderedBlocks).toHaveText([
    "Quote block",
    "First block",
    "Last block",
  ]);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(orderedBlocks).toHaveText([
    "First block",
    "Quote block",
    "Last block",
  ]);
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(orderedBlocks).toHaveText([
    "Quote block",
    "First block",
    "Last block",
  ]);

  await list.getByText("Last block").dragTo(list.locator("li").first());
  await expect(orderedBlocks).toHaveText([
    "Last block",
    "Quote block",
    "First block",
  ]);
  await editor(page).getByText("First block").click();
  await page.keyboard.press("Alt+Shift+ArrowUp");
  await expect(orderedBlocks).toHaveText([
    "Last block",
    "First block",
    "Quote block",
  ]);
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(orderedBlocks).toHaveText([
    "Last block",
    "First block",
    "Quote block",
  ]);
});

test("highlighted code, KaTeX and sanitized Mermaid survive reload and a Yjs note file", async ({
  page,
}) => {
  const external: string[] = [];
  page.on("request", (request) => {
    if (request.url().startsWith("https://example.invalid"))
      external.push(request.url());
  });
  await page.goto("/notes");
  await create(page, "Code and diagrams");
  await noteBody(page).click();
  await page.keyboard.type("```javascript ");
  await expect(editor(page).locator("pre")).toBeVisible();
  await page.keyboard.insertText('const name = "sample";');
  await expect(editor(page).locator("pre .hljs-keyword")).toHaveText("const");

  await noteBody(page).press("Control+End");
  await insert(page, "LaTeX equation");
  const equation = page.getByRole("textbox", { name: "LaTeX equation source" });
  const latex = "\\frac{a}{b}";
  await equation.fill(latex);
  await expect(editor(page).locator("math mfrac")).toHaveCount(1);

  await noteBody(page).press("Control+End");
  await insert(page, "Mermaid diagram");
  const diagram = page.getByRole("textbox", { name: "Mermaid diagram source" });
  const graph = "flowchart TD\n  A[Start] --> B[Finish]";
  await diagram.fill(
    'flowchart TD\n%%{init: {securityLevel: \'loose\'}}%%\nclick A "https://example.invalid""\n  A --> B',
  );
  await expect(
    page.getByText(/custom styles, links and embedded media/),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Mermaid diagram preview" }),
  ).toHaveCount(0);
  await diagram.fill(graph);
  const preview = page.getByRole("img", { name: "Mermaid diagram preview" });
  await expect
    .poll(() =>
      preview.evaluate((element) => (element as HTMLImageElement).naturalWidth),
    )
    .toBeGreaterThan(0);
  await expect(saved(page)).toBeVisible();
  expect(external).toEqual([]);

  await page.reload();
  await expect(equation).toHaveValue(latex);
  await expect(diagram).toHaveValue(graph);
  await expect(editor(page).locator("pre .hljs-keyword")).toHaveText("const");
  const doc = await savedNoteFile(page);
  const nodes = doc.getXmlFragment("body").toArray();
  expect(
    nodes
      .filter((node): node is Y.XmlElement => node instanceof Y.XmlElement)
      .map((node) => node.nodeName),
  ).toEqual(
    expect.arrayContaining(["codeBlock", "noteEquation", "noteDiagram"]),
  );
  expect(
    nodes
      .find(
        (node): node is Y.XmlElement =>
          node instanceof Y.XmlElement && node.nodeName === "noteDiagram",
      )
      ?.getAttribute("source"),
  ).toBe(graph);
  doc.destroy();
});

test.describe("touch viewport", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 760 } });

  test("split view keeps both notes editable with independent scroll across reload", async ({
    page,
  }) => {
    await page.goto("/notes");
    await create(page, "First pane");
    const lines = (prefix: string) =>
      Array.from({ length: 65 }, (_, index) => prefix + " " + index).join("\n");
    await paste(page, lines("First note line"), "text/plain");
    await expect(saved(page)).toBeVisible();
    await create(page, "Second pane");
    await paste(page, lines("Second note line"), "text/plain");
    await expect(saved(page)).toBeVisible();
    await page
      .getByRole("combobox", { name: "Split view" })
      .selectOption({ label: "First pane" });

    const primary = page.getByRole("region", { name: "Primary note" });
    const secondary = page.getByRole("region", { name: "Second note" });
    await expect(
      primary.getByRole("textbox", { name: "Note title" }),
    ).toHaveValue("Second pane");
    await expect(
      secondary.getByRole("textbox", { name: "Note title" }),
    ).toHaveValue("First pane");
    const primaryBody = primary.getByRole("textbox", {
      name: "Note body",
      exact: true,
    });
    const secondaryBody = secondary.getByRole("textbox", {
      name: "Note body",
      exact: true,
    });
    await primaryBody.locator("p").first().click();
    await page.keyboard.insertText("Primary edit ");
    await secondaryBody.locator("p").first().click();
    await page.keyboard.insertText("Secondary edit ");
    await expect(primaryBody).toContainText("Primary edit");
    await expect(secondaryBody).toContainText("Secondary edit");
    await expect(
      primary.getByText("Saved on device", { exact: true }),
    ).toBeVisible();
    await expect(
      secondary.getByText("Saved on device", { exact: true }),
    ).toBeVisible();

    await primary.evaluate((element) => (element.scrollTop = 320));
    await secondary.evaluate((element) => (element.scrollTop = 560));
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            Object.keys(sessionStorage).filter(
              (key) =>
                key.startsWith("anice.note-position") &&
                [320, 560].includes(
                  JSON.parse(sessionStorage.getItem(key)!).scroll,
                ),
            ).length,
        ),
      )
      .toBe(2);
    await page.reload();
    await expect(
      primary.getByRole("textbox", { name: "Note body", exact: true }),
    ).toContainText("Primary edit");
    await expect(
      secondary.getByRole("textbox", { name: "Note body", exact: true }),
    ).toContainText("Secondary edit");
    await expect(primaryBody).toContainText("Second note line 1");
    await expect(secondaryBody).toContainText("First note line 1");
    expect(await primary.evaluate((element) => element.scrollTop)).toBe(320);
    expect(await secondary.evaluate((element) => element.scrollTop)).toBe(560);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
  });
});
