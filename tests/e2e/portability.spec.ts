import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import * as Y from "yjs";
import { expect, test, type Page } from "./workspace-fixture";

const body = (page: Page) =>
  page.getByRole("textbox", { name: "Note body", exact: true });
const title = (page: Page) =>
  page.getByRole("textbox", { name: "Note title", exact: true });
const backup = (page: Page) =>
  page.getByRole("dialog", { name: "Workspace backup", exact: true });
const saved = (page: Page) =>
  page.getByText("Saved on device", { exact: true });

async function openBackup(page: Page) {
  await page
    .getByRole("button", { name: "Workspace backup", exact: true })
    .click();
}
async function download(page: Page, name: string) {
  const pending = page.waitForEvent("download", { timeout: 10000 });
  await page.getByRole("button", { name, exact: true }).click();
  const file = await pending;
  return readFile((await file.path())!);
}
async function importText(page: Page, name: string, text: string) {
  await page.getByRole("button", { name: "Import note", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Import note", exact: true });
  await dialog.getByLabel("Markdown or HTML file").setInputFiles({
    name,
    mimeType: "text/plain",
    buffer: Buffer.from(text),
  });
  await expect(
    dialog.getByRole("region", { name: "Note import preview" }),
  ).toBeVisible();
  return dialog;
}
async function create(page: Page, name: string, text: string) {
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await expect(body(page)).toBeEditable();
  await title(page).fill(name);
  await body(page).fill(text);
  await expect(saved(page)).toBeVisible();
  return new URL(page.url()).searchParams.get("note")!;
}

test("Markdown and sanitized HTML import, loss disclosures, HTML and local print preserve readable order", async ({
  page,
  context,
}) => {
  const external: string[] = [];
  context.on("request", (request) => {
    if (request.url().includes("invalid.example")) external.push(request.url());
  });
  await page.addInitScript(() => {
    const getter = Object.getOwnPropertyDescriptor(
      HTMLIFrameElement.prototype,
      "contentWindow",
    )?.get;
    Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
      get() {
        const target = getter?.call(this) as Window | null;
        if (target && this.classList.contains("portable-print-frame")) {
          target.print = () => {
            document.documentElement.dataset.printText =
              target.document.body.textContent ?? "";
          };
        }
        return target;
      },
    });
  });
  await page.goto("/notes");
  const markdown =
    "# Field guide\n\nFirst **entry**.\n\n- [x] Counted\n\n| Name | Total |\n| --- | --- |\n| Birds | 3 |\n\n<aside data-note-callout><p>Review this</p></aside>\n\nLast paragraph.";
  const draft = await importText(page, "field.md", markdown);
  await expect(
    draft.getByRole("heading", { name: "Field guide" }),
  ).toBeVisible();
  await draft.getByRole("button", { name: "Create imported note" }).click();
  await expect(title(page)).toHaveValue("Field guide");
  await expect(body(page).locator("strong")).toHaveText("entry");
  await expect(body(page).getByRole("checkbox")).toBeChecked();
  await expect(body(page).getByRole("cell", { name: "Birds" })).toBeVisible();
  await expect(body(page).locator("[data-note-callout]")).toContainText(
    "Review this",
  );
  await page.getByRole("button", { name: "Export note", exact: true }).click();
  const exporter = page.getByRole("dialog", {
    name: "Export note",
    exact: true,
  });
  await exporter.getByRole("button", { name: "Prepare saved note" }).click();
  await expect(
    exporter.getByRole("region", { name: "Markdown limitations" }),
  ).toContainText("Callouts become block quotes");
  const md = (await download(page, "Download Markdown")).toString();
  expect(md).toContain("# Field guide");
  expect(md).toContain("**entry**");
  expect(md).toContain("[x] Counted");
  expect(md).toContain("Birds");
  expect(md).toContain("Markdown export limitations");
  expect(md).toContain("> Review this");
  const html = (await download(page, "Download HTML")).toString();
  expect(html).toContain("<strong>entry</strong>");
  expect(html.indexOf("First")).toBeLessThan(html.indexOf("Last paragraph"));
  expect(html).toContain("default-src 'none'");

  await exporter.getByRole("button", { name: "Print or save as PDF" }).click();
  await expect(page.locator("html")).toHaveAttribute(
    "data-print-text",
    /Field guide.*First.*Last paragraph/s,
  );
  const printed = await context.newPage();
  await printed.setContent(html);
  const pdf = await printed.pdf({ printBackground: true });
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  await printed.close();
  await exporter.getByRole("button", { name: "Close dialog" }).click();

  const htmlDraft = await importText(
    page,
    "hostile.html",
    '<title>Imported HTML</title><script>fetch("https://invalid.example/script")</script><p onclick="alert(1)">Safe <b>content</b></p><img src="https://invalid.example/img"><a href="javascript:alert(1)">Unsafely linked</a>',
  );
  await expect(htmlDraft.getByText(/Active content.*removed/)).toBeVisible();
  await htmlDraft.getByRole("button", { name: "Create imported note" }).click();
  await expect(title(page)).toHaveValue("Imported HTML");
  await expect(body(page)).toHaveText("Safe contentUnsafely linked");
  await expect(
    body(page).locator("script, img, a[href], [onclick]"),
  ).toHaveCount(0);
  expect(external).toHaveLength(0);
});

type Archive = {
  format: string;
  version: number;
  entries: { path: string; sha256: string; data: string }[];
};
function content(archive: Archive) {
  const entry = archive.entries.find(({ path }) => path === "metadata.json")!;
  return JSON.parse(
    Buffer.from(entry.data, "base64").toString("utf8"),
    (_key, value: unknown) => {
      if (typeof value === "string" && /^payload\/[0-9]+\.bin$/.test(value))
        return (
          archive.entries.find(({ path }) => path === value)?.data ?? value
        );
      return value;
    },
  ) as unknown;
}
async function chooseArchive(page: Page, value: Archive) {
  await backup(page)
    .getByLabel("Workspace archive")
    .setInputFiles({
      name: "backup.anice-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(value)),
    });
}

test("a verified workspace archive restores into a clean offline installation and preserves content and relationships", async ({
  browser,
  page,
}) => {
  test.setTimeout(70_000);
  await page.goto("/notes");
  const target = await create(page, "Field record", "Saved canonical text");
  await page
    .getByRole("button", { name: "Version history", exact: true })
    .click();
  const versions = page.getByRole("dialog", {
    name: "Version history",
    exact: true,
  });
  await versions.getByRole("button", { name: "Save current version" }).click();
  await expect(versions.getByLabel("Saved versions")).toBeVisible();
  await versions.getByRole("button", { name: "Close", exact: true }).click();
  const source = await create(page, "Source note", "Reference ");
  await body(page).press("End");
  await page.keyboard.type("[[Field record]]");
  await expect(
    body(page).getByRole("link", { name: "Field record" }),
  ).toBeVisible();
  await expect(saved(page)).toBeVisible();
  const trash = await create(page, "Recently removed", "Recover this note");
  await page.getByRole("button", { name: "Delete note?" }).click();
  await page
    .getByRole("button", { name: "Move to Trash", exact: true })
    .click();
  await expect(page.getByText("This note is in Trash.")).toBeVisible();

  const template = new Y.Doc();
  template.getMap("metadata").set("title", "Reusable template");
  const templateBytes = Array.from(Y.encodeStateAsUpdate(template));
  template.destroy();
  // Seed a complete stored-record fixture alongside notes created through the editor.
  await page.evaluate(
    async ({ target, source, templateBytes }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open("anice-workspace");
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      const tx = db.transaction(
        ["workspaces", "notes", "items", "blobs", "lifecycle", "versions"],
        "readwrite",
      );
      const workspaces = tx.objectStore("workspaces");
      const personal = workspaces.get("personal");
      personal.onsuccess = () => {
        const id: string = personal.result.id;
        workspaces.add(
          {
            id: "travel-workspace",
            name: "Travel",
            preferences: { view: "gallery", sort: "modified", pinsFirst: true },
            retention: {
              historyDays: 1,
              trashDays: null,
              attachmentCleanup: "remove-unreferenced",
            },
          },
          "travel-workspace",
        );
        const items = tx.objectStore("items");
        items.add({ id: "notebook-1", kind: "notebook", name: "Logbook" }, [
          "travel-workspace",
          "notebook",
          "notebook-1",
        ]);
        items.add(
          {
            id: "folder-1",
            kind: "folder",
            name: "Reports",
            parentId: "notebook-1",
          },
          ["travel-workspace", "folder", "folder-1"],
        );
        items.add(
          {
            id: "smart-1",
            kind: "smart-folder",
            name: "Tagged reports",
            filter: {
              tags: ["field"],
              tagMode: "all",
              dateField: "created",
              statuses: [],
            },
          },
          ["travel-workspace", "smart-folder", "smart-1"],
        );
        items.add(
          {
            id: "template-1",
            kind: "template",
            name: "Trip template",
            document: new Uint8Array(templateBytes),
          },
          [id, "template", "template-1"],
        );
        const notes = tx.objectStore("notes");
        const move = notes.get([id, target]);
        move.onsuccess = () =>
          notes.put({
            ...move.result,
            locationWorkspaceId: "travel-workspace",
            containerId: "folder-1",
            tags: ["field", "verified"],
            pinned: true,
          });
        items.add(
          {
            id: "file-record",
            kind: "attachment",
            name: "record.txt",
            noteId: target,
            blobId: "file-data",
          },
          [id, "attachment", "file-record"],
        );
        items.add(
          {
            id: "task-record",
            kind: "task",
            title: "Keep this task",
            completed: true,
          },
          [id, "task", "task-record"],
        );
        const time = {
          local: "2026-12-15T12:00",
          zone: "UTC",
          at: Date.parse("2026-12-15T12:00:00Z"),
        };
        items.add(
          { kind: "project", id: "travel-project", name: "Trip plan" },
          ["travel-workspace", "project", "travel-project"],
        );
        items.add(
          {
            kind: "countdown",
            id: "travel-countdown",
            name: "Departure",
            target: time,
          },
          ["travel-workspace", "countdown", "travel-countdown"],
        );
        items.add(
          {
            kind: "countdown",
            id: "study-countdown",
            name: "Ecology examination",
            revision: 3,
            category: "exam",
            target: { kind: "date", date: "2026-12-15", zone: "Asia/Kolkata" },
            accent: "green",
            linkedItem: { kind: "task", id: "travel-task" },
            exam: {
              subject: "Ecology",
              revisionPlan: { kind: "note", id: target },
            },
            pinned: true,
            archived: false,
            completed: false,
            hideTitle: true,
          },
          ["travel-workspace", "countdown", "study-countdown"],
        );
        items.add(
          {
            kind: "task",
            id: "travel-task",
            title: "Review report",
            status: "todo",
            priority: "high",
            createdAt: 1,
            revision: 2,
            occurrence: 2,
            deadline: "2026-12-15",
            due: { kind: "time", ...time },
            repeat: { unit: "week", interval: 1 },
            links: [
              { kind: "note", id: target },
              { kind: "project", id: "travel-project" },
              { kind: "countdown", id: "travel-countdown" },
            ],
          },
          ["travel-workspace", "task", "travel-task"],
        );
        items.add(
          {
            kind: "task-view",
            id: "travel-view",
            name: "Priority reports",
            priority: "high",
            projectId: "travel-project",
          },
          ["travel-workspace", "task-view", "travel-view"],
        );
        items.add(
          {
            kind: "task-completion",
            id: "travel-completion",
            taskId: "travel-task",
            occurrence: 1,
            completedAt: 2,
            previousStatus: "in-progress",
            source: "status",
            recurring: true,
          },
          ["travel-workspace", "task-completion", "travel-completion"],
        );
        tx.objectStore("blobs").add(
          { mediaType: "text/plain", bytes: new Uint8Array([17, 23, 255]) },
          [id, "file-data"],
        );
        tx.objectStore("lifecycle").add({
          workspaceId: id,
          noteId: "removed-forever",
          locationWorkspaceId: id,
          operationId: "deleted-on-source",
          generation: 3,
          changedAt: 2,
          state: "deleted",
        });
        const reference = notes.get([id, source]);
        reference.onsuccess = () =>
          notes.put({
            ...reference.result,
            favorite: true,
            dailyDate: "2026-12-12",
            revisitAt: 90,
          });
        const versions = tx
          .objectStore("versions")
          .index("note")
          .openCursor([id, target]);
        versions.onsuccess = () => {
          if (!versions.result) return;
          versions.result.update({ ...versions.result.value, createdAt: 2 });
          versions.result.continue();
        };
      };
      try {
        await new Promise<void>((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onabort = () => reject(tx.error);
        });
      } finally {
        db.close();
      }
    },
    { target, source, templateBytes },
  );

  await page.goto("/timing");
  await page.getByLabel("Named time zone").fill("Pacific/Auckland");
  await page.getByRole("button", { name: "Add world clock" }).click();
  await expect(
    page.getByText("Pacific/Auckland", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start stopwatch" }).click();
  await page.getByRole("button", { name: "Stop stopwatch" }).click();
  await expect(page.getByText(/^Completed · 00:/)).toBeVisible();
  await page.getByRole("button", { name: "Start focus", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  await page.goto("/notes");
  await openBackup(page);
  const bytes = await download(page, "Back up all workspaces");
  const original = JSON.parse(bytes.toString("utf8")) as Archive;
  expect(original.version).toBe(9);
  expect(JSON.stringify(content(original))).toContain("Pacific/Auckland");
  expect(JSON.stringify(content(original))).toContain("ERf/");
  const clean = await browser.newContext();
  try {
    const restored = await clean.newPage();
    await restored.goto(new URL("/notes", page.url()).href);
    await restored
      .getByRole("button", { name: "Skip onboarding", exact: true })
      .click();
    await expect
      .poll(() =>
        restored.evaluate(
          async () =>
            (await navigator.serviceWorker.getRegistration())?.active?.state,
        ),
      )
      .toBe("activated");
    await clean.setOffline(true);
    await restored.reload();
    await openBackup(restored);

    const unsafe = structuredClone(original);
    unsafe.entries.push({ ...unsafe.entries[0]!, path: "../escape" });
    await chooseArchive(restored, unsafe);
    await expect(backup(restored).getByRole("alert")).toContainText(
      "invalid entry path",
    );
    await expect(
      backup(restored).getByRole("button", {
        name: "Restore verified archive",
      }),
    ).toHaveCount(0);

    const corrupt = structuredClone(original);
    corrupt.entries[0]!.sha256 = "0".repeat(64);
    await chooseArchive(restored, corrupt);
    await expect(backup(restored).getByRole("alert")).toContainText(
      "integrity verification failed",
    );
    await chooseArchive(restored, { ...original, version: 6 });
    const apply = backup(restored).getByRole("button", {
      name: "Restore verified archive",
    });
    await expect(apply).toBeVisible();
    await restored.evaluate(() => {
      const add = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (value, key) {
        if (
          this.name === "blobs" &&
          !sessionStorage.getItem("checked-rollback")
        ) {
          sessionStorage.setItem("checked-rollback", "yes");
          throw new Error("Simulated restore failure");
        }
        return add.call(this, value, key);
      };
    });
    await apply.click();
    await expect(backup(restored).getByRole("alert")).toContainText(
      "Simulated restore failure",
    );
    await apply.click();
    await expect(backup(restored)).toBeHidden();

    await restored.goto(new URL("/notes?note=" + source, page.url()).href);
    await expect(title(restored)).toHaveValue("Source note");
    await body(restored).getByRole("link", { name: "Field record" }).click();
    expect(new URL(restored.url()).searchParams.get("note")).toBe(target);
    await expect(body(restored)).toHaveText("Saved canonical text");
    await expect(
      restored
        .getByRole("region", { name: "Backlinks" })
        .getByRole("link", { name: "Source note" }),
    ).toBeVisible();
    await expect(
      restored
        .getByRole("combobox", { name: "Workspace", exact: true })
        .locator("option:checked"),
    ).toHaveText("Travel");
    await openBackup(restored);
    const roundTrip = JSON.parse(
      (await download(restored, "Back up all workspaces")).toString(),
    ) as Archive;
    expect(content(roundTrip)).toEqual(content(original));
    await chooseArchive(restored, original);
    await apply.click();
    await expect(backup(restored).getByRole("alert")).toContainText(
      "already has workspace data",
    );
    await backup(restored)
      .getByRole("button", { name: "Close dialog" })
      .click();
    await restored.goto(new URL("/notes?note=" + trash, page.url()).href);
    await expect(restored.getByText("This note is in Trash.")).toBeVisible();
    await expect(body(restored)).toHaveText("Recover this note");
    await restored.getByRole("link", { name: "Timing", exact: true }).click();
    await expect(
      restored.getByText("Pacific/Auckland", { exact: true }),
    ).toBeVisible();
    await expect(restored.getByText(/^Completed · 00:/)).toBeVisible();
    await expect(
      restored.getByRole("button", { name: "Start focus", exact: true }),
    ).toBeEnabled();
  } finally {
    await clean.close();
  }
});

test("version 1 archives migrate during staging", async ({ page }) => {
  await page.goto("/notes");
  await openBackup(page);
  const doc = new Y.Doc();
  doc.getMap("metadata").set("title", "Legacy note");
  const paragraph = new Y.XmlElement("paragraph");
  const text = new Y.XmlText();
  doc.getXmlFragment("body").insert(0, [paragraph]);
  paragraph.insert(0, [text]);
  text.insert(0, "Keep this older note");
  const payload = Buffer.from(Y.encodeStateAsUpdate(doc));
  doc.destroy();
  const ref = { workspaceId: "legacy-workspace", noteId: "legacy-note" };
  const bytes = Buffer.from(
    JSON.stringify({
      workspaces: [
        {
          personal: true,
          workspace: { id: "legacy-workspace", name: "Migrated workspace" },
        },
      ],
      notes: [{ ...ref, createdAt: 1, trashedAt: 2 }],
      updates: [{ ref, updateId: "legacy-update", bytes: "payload/1.bin" }],
      items: [],
      blobs: [],
    }),
  );
  await chooseArchive(page, {
    format: "anice-workspace-backup",
    version: 1,
    entries: [
      {
        path: "metadata.json",
        sha256: createHash("sha256").update(bytes).digest("hex"),
        data: bytes.toString("base64"),
      },
      {
        path: "payload/1.bin",
        sha256: createHash("sha256").update(payload).digest("hex"),
        data: payload.toString("base64"),
      },
    ],
  });
  await backup(page)
    .getByRole("button", { name: "Restore verified archive" })
    .click();
  await expect(
    page
      .getByRole("combobox", { name: "Workspace", exact: true })
      .locator("option:checked"),
  ).toHaveText("Migrated workspace");
  await page.goto("/notes?note=legacy-note");
  await expect(page.getByText("This note is in Trash.")).toBeVisible();
  await page.getByRole("button", { name: "Restore note", exact: true }).click();
  await expect(body(page)).toBeEditable();
  await expect(body(page)).toHaveText("Keep this older note");
});

test("visible automatic backup verifies a file in a persisted permitted directory", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "showDirectoryPicker", {
      value: async () =>
        (await navigator.storage.getDirectory()).getDirectoryHandle(
          "backup-fixture",
          { create: true },
        ),
    });
  });
  await page.goto("/notes");
  await create(page, "Back up this note", "Offline data");
  await openBackup(page);
  await backup(page)
    .getByRole("button", { name: "Choose backup folder" })
    .click();
  await expect(
    backup(page).getByText("Local backup folder selected."),
  ).toBeVisible();
  await backup(page).getByLabel("Backup interval (days)").fill("7");
  await backup(page).getByRole("button", { name: "Save interval" }).click();
  await expect(backup(page).getByText("Backup interval saved.")).toBeVisible();
  await backup(page)
    .getByRole("button", { name: "Snooze reminder", exact: true })
    .click();
  await expect(
    backup(page).getByText("Reminder snoozed for one backup interval."),
  ).toBeVisible();
  await expect(
    backup(page).getByText("No verified folder backup recorded."),
  ).toBeVisible();
  await page.reload();
  await openBackup(page);
  await expect(backup(page).getByText(/^Last verified write/)).toBeVisible();
  const files = await page.evaluate(async () => {
    const folder = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle("backup-fixture");
    const result: string[] = [];
    for await (const file of (
      folder as FileSystemDirectoryHandle & {
        values(): AsyncIterable<FileSystemFileHandle>;
      }
    ).values()) {
      if (file.kind === "file")
        result.push(
          await (await (file as FileSystemFileHandle).getFile()).text(),
        );
    }
    return result;
  });
  expect(files).toHaveLength(1);
  expect(JSON.parse(files[0]!)).toMatchObject({
    format: "anice-workspace-backup",
    version: 9,
  });
});
