import * as Y from "yjs";
import { expect, test, type Page } from "./workspace-fixture";

type SeedNote = {
  id: string;
  title: string;
  links?: string[];
  tags?: string[];
  folder?: string;
  locked?: boolean;
  trashed?: boolean;
  workspace?: string;
  modifiedAt?: number;
};

async function seed(page: Page, notes: SeedNote[]) {
  await page.goto("/");
  const personal = await page
    .getByRole("combobox", { name: "Dashboard workspace" })
    .inputValue();
  const records = notes.map(
    ({
      id,
      title,
      links,
      tags,
      folder,
      locked,
      trashed,
      workspace,
      modifiedAt,
    }) => {
      const doc = new Y.Doc();
      try {
        const meta = doc.getMap("metadata");
        meta.set("title", title);
        const paragraph = new Y.XmlElement("paragraph");
        doc.getXmlFragment("body").insert(0, [paragraph]);
        const text = new Y.XmlText();
        paragraph.insert(0, [text]);
        text.insert(0, "Committed note contents. ");
        for (const target of links ?? []) {
          const reference = new Y.XmlElement("noteReference");
          reference.setAttribute("targetId", target);
          reference.setAttribute("label", "Saved reference");
          paragraph.insert(paragraph.length, [reference]);
        }
        return {
          note: {
            workspaceId: workspace ?? personal,
            locationWorkspaceId: workspace ?? personal,
            noteId: id,
            createdAt: 1,
            modifiedAt: modifiedAt ?? 1,
            tags,
            ...(folder && { containerId: folder }),
            ...(locked && { vaultState: "locked" }),
            ...(trashed && { trashedAt: 2 }),
          },
          bytes: Array.from(Y.encodeStateAsUpdate(doc)),
        };
      } finally {
        doc.destroy();
      }
    },
  );
  await page.evaluate(
    async ({ records, personal }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open("anice-workspace");
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      try {
        const transaction = db.transaction(
          ["notes", "updates", "items", "workspaces"],
          "readwrite",
        );
        const complete = new Promise<void>((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onabort = () => reject(transaction.error);
        });
        const workspaces = transaction.objectStore("workspaces");
        workspaces.add(
          { id: "elsewhere", name: "Other workspace" },
          "elsewhere",
        );
        workspaces.add(
          { id: "vault", name: "Locked workspace", vaultState: "locked" },
          "vault",
        );
        const items = transaction.objectStore("items");
        items.add(
          {
            kind: "folder",
            id: "private-folder",
            name: "Locked folder",
            vaultState: "locked",
          },
          [personal, "folder", "private-folder"],
        );
        items.add(
          {
            kind: "folder",
            id: "private-child",
            name: "Nested folder",
            parentId: "private-folder",
          },
          [personal, "folder", "private-child"],
        );
        items.add({ kind: "project", id: "project-1", name: "Field survey" }, [
          personal,
          "project",
          "project-1",
        ]);
        items.add(
          {
            id: "task-1",
            kind: "task",
            title: "Read the map",
            status: "todo",
            priority: "normal",
            revision: 1,
            occurrence: 1,
            createdAt: 1,
            links: [
              { kind: "project", id: "project-1" },
              { kind: "note", id: "target" },
            ],
          },
          [personal, "task", "task-1"],
        );
        for (const { note, bytes } of records) {
          transaction.objectStore("notes").add(note);
          const ref = { workspaceId: note.workspaceId, noteId: note.noteId };
          transaction.objectStore("updates").add({
            ...ref,
            ref,
            updateId: "initial",
            bytes: new Uint8Array(bytes),
          });
        }
        await complete;
      } finally {
        db.close();
      }
    },
    { records, personal },
  );
  return personal;
}

const graphView = (page: Page) =>
  page.getByRole("region", { name: "Graph view" });
const related = (page: Page) =>
  page.getByRole("region", { name: "Related notes" });
const find = (page: Page) =>
  page.getByRole("searchbox", { name: "Find a note" });

test("local graph shows only saved links, opens notes and restores dragged positions", async ({
  page,
}) => {
  test.setTimeout(65_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  const personal = await seed(page, [
    {
      id: "center",
      title: "Survey notes",
      modifiedAt: 3,
      links: [
        "target",
        "target",
        "locked-note",
        "private-child-note",
        "outside-note",
        "vault-note",
        "trashed-note",
        "missing-note",
      ],
    },
    { id: "target", title: "Trail map", tags: ["subject:Geography", "routes"] },
    { id: "backlink", title: "Field journal", links: ["center"] },
    { id: "isolated", title: "Unlinked work", tags: ["routes"] },
    {
      id: "locked-note",
      title: "Restricted direct",
      locked: true,
      links: ["center"],
    },
    {
      id: "private-child-note",
      title: "Restricted nested",
      folder: "private-child",
    },
    {
      id: "outside-note",
      title: "Restricted elsewhere",
      workspace: "elsewhere",
      links: ["center"],
    },
    { id: "vault-note", title: "Restricted vault", workspace: "vault" },
    { id: "trashed-note", title: "Restricted trash", trashed: true },
  ]);
  await page.goto("/notes?note=center");
  await page.getByRole("link", { name: "View local graph" }).click();
  await expect(page).toHaveURL(/\/graph\?note=center$/);
  await expect(graphView(page)).toContainText(
    "3 of 3 notes on the canvas · 2 explicit links",
  );
  await expect(graphView(page).locator("canvas").first()).toBeVisible();
  await expect(
    related(page)
      .getByRole("region", { name: "Links from this note" })
      .getByRole("link", { name: "Trail map" }),
  ).toBeVisible();
  await expect(
    related(page)
      .getByRole("region", { name: "Backlinks" })
      .getByRole("link", { name: "Field journal" }),
  ).toBeVisible();
  await find(page).fill("Restricted");
  await expect(
    page.getByText("0 matching notes", { exact: true }),
  ).toBeVisible();
  await find(page).clear();

  await graphView(page)
    .getByRole("button", { name: "Center selection" })
    .click();
  const stage = graphView(page).getByRole("group", { name: "2D note graph" });
  await stage.scrollIntoViewIfNeeded();
  const box = (await stage.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 75, y + 30, { steps: 10 });
  await page.mouse.up();
  await expect(graphView(page).getByRole("status")).toHaveText(
    "Node position saved on this device.",
  );
  const key = "anice.graph.positions.v1:" + personal + ":local:center";
  const stored = await page.evaluate((key) => localStorage.getItem(key), key);
  expect(JSON.parse(stored!)[0][0]).toBe("center");
  await page.reload();
  await expect(graphView(page).locator("canvas").first()).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    stored,
  );
  await graphView(page).getByRole("button", { name: "Zoom in" }).click();
  await stage.press("ArrowLeft");
  await graphView(page)
    .getByRole("button", { name: "Center selection" })
    .click();
  const reopenedBox = (await stage.boundingBox())!;
  const cx = reopenedBox.x + reopenedBox.width / 2;
  const cy = reopenedBox.y + reopenedBox.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx - 16, cy, { steps: 5 });
  await page.mouse.up();
  const draggedAgain = JSON.parse(
    (await page.evaluate((key) => localStorage.getItem(key), key))!,
  );
  expect(draggedAgain[0][1]).toBeGreaterThan(0);
  expect(draggedAgain[0][1]).toBeLessThan(JSON.parse(stored!)[0][1]);
  await graphView(page)
    .getByRole("button", { name: "Center selection" })
    .click();
  await page.mouse.dblclick(cx, cy);
  await expect(page).toHaveURL(/\/notes\?note=center$/);
  await page.getByRole("link", { name: "View local graph" }).click();

  await page
    .getByRole("button", { name: "Workspace graph", exact: true })
    .click();
  await expect(graphView(page)).toContainText(
    "4 of 4 notes on the canvas · 2 explicit links",
  );
  await page
    .getByRole("combobox", { name: "Subject filter" })
    .selectOption("geography");
  await expect(graphView(page)).toContainText(
    "1 of 1 note on the canvas · 0 explicit links",
  );
  await page.getByRole("combobox", { name: "Subject filter" }).selectOption("");
  await page
    .getByRole("combobox", { name: "Project filter" })
    .selectOption("project-1");
  await expect(
    related(page).getByRole("heading", { name: "Trail map" }),
  ).toBeVisible();
  await page.getByRole("combobox", { name: "Project filter" }).selectOption("");
  await page
    .getByRole("button", { name: "Isolated notes", exact: true })
    .click();
  await expect(
    related(page).getByRole("heading", { name: "Unlinked work" }),
  ).toBeVisible();

  await page.goto("/graph?note=locked-note");
  await expect(
    page.getByText("This note is unavailable in the graph."),
  ).toBeVisible();
  await expect(find(page)).toHaveCount(0);
  await page.goto("/graph?note=center");
  await related(page)
    .getByRole("link", { name: "Field journal" })
    .press("Enter");
  await expect(page).toHaveURL(/\/notes\?note=backlink$/);
  await page
    .getByRole("textbox", { name: "Note body", exact: true })
    .fill("This reference was removed.");
  await expect(
    page.getByText("Saved on device", { exact: true }),
  ).toBeVisible();
  await page.goto("/graph?note=center");
  await expect(graphView(page)).toContainText(
    "2 of 2 notes on the canvas · 1 explicit link",
  );
  await expect(
    related(page).getByRole("link", { name: "Field journal" }),
  ).toHaveCount(0);
});

test("workspace graph bounds rendering and finds notes on later pages offline with reduced motion", async ({
  page,
  context,
}) => {
  test.setTimeout(65_000);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seed(
    page,
    Array.from({ length: 500 }, (_, index) => ({
      id: "archive-" + index,
      title: "Archive note " + String(index).padStart(3, "0"),
      modifiedAt: index === 0 ? 3 : 1,
      links: index === 0 ? ["archive-1"] : [],
    })),
  );
  await page.goto("/graph");
  await expect(graphView(page)).toContainText(
    "2 of 2 notes on the canvas · 1 explicit link",
  );
  await page
    .getByRole("button", { name: "Workspace graph", exact: true })
    .click();
  await expect(graphView(page)).toContainText("120 of 500 notes on the canvas");
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          (await navigator.serviceWorker.getRegistration())?.active?.state,
      ),
    )
    .toBe("activated");
  await context.setOffline(true);
  await page.reload();
  await expect(graphView(page)).toContainText("120 of 500 notes on the canvas");
  await find(page).fill("499");
  await page
    .getByRole("button", { name: "Archive note 499", exact: true })
    .press("Enter");
  await expect(graphView(page)).toContainText("Page 5 of 5");
  await expect(
    related(page).getByRole("heading", { name: "Archive note 499" }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await related(page).getByRole("link", { name: "Open note" }).press("Enter");
  await expect(page).toHaveURL(/\/notes\?note=archive-499$/);
});
