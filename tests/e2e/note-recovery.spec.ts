import { expect, test, type Page } from "./workspace-fixture";

const title = (page: Page) =>
  page.getByRole("textbox", { name: "Note title", exact: true });
const body = (page: Page) =>
  page.getByRole("textbox", { name: "Note body", exact: true });
const history = (page: Page) =>
  page.getByRole("dialog", { name: "Version history" });
const urlId = (page: Page) => new URL(page.url()).searchParams.get("note")!;

async function saved(page: Page) {
  await expect(
    page.getByText("Saved on device", { exact: true }),
  ).toBeVisible();
}
async function create(page: Page, name: string, text: string) {
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await expect(body(page)).toBeEditable();
  await title(page).fill(name);
  await body(page).fill(text);
  await saved(page);
  return urlId(page);
}
async function versions(page: Page) {
  await page
    .getByRole("button", { name: "Version history", exact: true })
    .click();
  return history(page).getByRole("combobox", { name: "Saved versions" });
}
async function closeHistory(page: Page) {
  await history(page)
    .getByRole("button", { name: "Close", exact: true })
    .click();
}
async function trash(page: Page) {
  await page.getByRole("button", { name: "Delete note?" }).click();
  await page
    .getByRole("button", { name: "Move to Trash", exact: true })
    .click();
  await expect(page.getByText("This note is in Trash.")).toBeVisible();
}

test("dated history previews and compares versions, then restores the same immutable version twice", async ({
  page,
  context,
}) => {
  test.setTimeout(50000);
  await page.goto("/notes");
  const id = await create(page, "First heading", "Original text");
  await body(page).press("Control+a");
  await page.getByRole("button", { name: "Bold", exact: true }).click();
  await saved(page);
  const picker = await versions(page);
  await expect(picker.locator("option")).toHaveText([/Automatic version · .+/]);
  const original = await picker.inputValue();
  await expect(
    history(page).getByRole("region", { name: "Version preview" }),
  ).toContainText("Original text");
  await closeHistory(page);

  await title(page).fill("Second heading");
  await body(page).fill("Intervening text");
  await saved(page);
  await versions(page);
  await history(page)
    .getByRole("button", { name: "Save current version" })
    .click();
  await expect(
    history(page).getByText("Version saved.", { exact: true }),
  ).toBeVisible();
  await expect(picker.locator("option:checked")).toHaveText(
    /^Saved version · /,
  );
  const second = await picker.inputValue();
  await picker.selectOption(original);
  const comparison = history(page).getByRole("region", {
    name: "Changes since this version",
  });
  await expect(comparison).toContainText(
    "Title changed from First heading to Second heading",
  );
  await expect(comparison.locator("pre del")).toHaveText("Original text");
  await expect(comparison.locator("pre ins")).toHaveText("Intervening text");

  const other = await context.newPage();
  await other.goto("/notes?note=" + id);
  await expect(title(other)).toHaveValue("Second heading");
  await history(page)
    .getByRole("button", { name: "Restore this version" })
    .click();
  await history(page)
    .getByRole("button", { name: "Confirm restore version" })
    .click();
  await expect(
    history(page).getByText("Version restored as a new current version."),
  ).toBeVisible();
  await expect(picker.locator("option")).toHaveCount(3);
  const firstRestore = await picker.inputValue();
  expect(firstRestore).not.toBe(original);
  await expect(title(other)).toHaveValue("First heading");
  await expect(body(other).locator("strong")).toHaveText("Original text");
  await closeHistory(page);

  await body(page).fill("Later text that should remain recoverable");
  await saved(page);
  await versions(page);
  await picker.selectOption(original);
  await history(page)
    .getByRole("button", { name: "Restore this version" })
    .click();
  await history(page)
    .getByRole("button", { name: "Confirm restore version" })
    .click();
  await expect(picker.locator("option")).toHaveCount(5);
  expect(await picker.inputValue()).not.toBe(firstRestore);
  await picker.selectOption(second);
  await expect(
    history(page).getByRole("region", { name: "Version preview" }),
  ).toContainText("Intervening text");
  await picker.selectOption({
    label:
      (await picker
        .locator("option")
        .filter({ hasText: "Before restore" })
        .textContent()) ?? "",
  });
  await expect(
    history(page).getByRole("region", { name: "Version preview" }),
  ).toContainText("Later text that should remain recoverable");
  await picker.selectOption(original);
  await expect(
    history(page).getByRole("region", { name: "Version preview" }),
  ).toContainText("Original text");
  await closeHistory(page);
  await page.reload();
  expect(urlId(page)).toBe(id);
  await expect(title(page)).toHaveValue("First heading");
  await expect(body(page).locator("strong")).toHaveText("Original text");
});

async function readRecovery(page: Page, ids: string[]) {
  return page.evaluate(async (ids) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("anice-workspace");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const tx = db.transaction([
      "workspaces",
      "notes",
      "items",
      "blobs",
      "versions",
      "updates",
      "lifecycle",
    ]);
    function read<T>(req: IDBRequest<T>) {
      return new Promise<T>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    try {
      const { id: workspace } = (await read(
        tx.objectStore("workspaces").get("personal"),
      )) as { id: string };
      return {
        notes: await Promise.all(
          ids.map(async (id) => ({
            exists: Boolean(
              await read(tx.objectStore("notes").getKey([workspace, id])),
            ),
            marker: (await read(
              tx.objectStore("lifecycle").get([workspace, id]),
            )) as { state: string; generation: number } | undefined,
            versions: await read(
              tx.objectStore("versions").index("note").count([workspace, id]),
            ),
            updates: await read(
              tx.objectStore("updates").index("note").count([workspace, id]),
            ),
          })),
        ),
        attachments: await read(tx.objectStore("items").getAllKeys()),
        blobs: await read(tx.objectStore("blobs").getAllKeys()),
      };
    } finally {
      db.close();
    }
  }, ids);
}

async function seedFiles(
  page: Page,
  attachments: { note: string; blob: string; id: string }[],
) {
  await page.evaluate(async (attachments) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("anice-workspace");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    const tx = db.transaction(["workspaces", "items", "blobs"], "readwrite");
    const workspace = tx.objectStore("workspaces").get("personal");
    workspace.onsuccess = () => {
      const id: string = workspace.result.id;
      for (const item of attachments) {
        tx.objectStore("items").add(
          {
            kind: "attachment",
            id: item.id,
            noteId: item.note,
            blobId: item.blob,
            name: item.blob + ".txt",
          },
          [id, "attachment", item.id],
        );
        tx.objectStore("blobs").put(
          {
            bytes: new Uint8Array([1, 2, 3]),
            mediaType: "text/plain",
          },
          [id, item.blob],
        );
      }
    };
    try {
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }, attachments);
}

test("Trash recovery keeps links and files; confirmed permanent deletion removes only unreferenced files", async ({
  page,
}) => {
  await page.goto("/notes");
  const target = await create(page, "Trail plan", "Bring the map");
  const source = await create(page, "Trip notebook", "Plan: ");
  await body(page).press("End");
  await page.keyboard.type("[[Trail plan]]");
  await expect(
    body(page).getByRole("link", { name: "Trail plan" }),
  ).toBeVisible();
  await saved(page);
  await seedFiles(page, [
    { note: target, blob: "exclusive", id: "first" },
    { note: target, blob: "shared", id: "second" },
    { note: source, blob: "shared", id: "third" },
  ]);
  await page.goto("/notes?note=" + target);
  await versions(page);
  const manual = history(page).getByRole("button", {
    name: "Save current version",
  });
  await manual.click();
  await expect(
    history(page).getByRole("combobox", { name: "Saved versions" }),
  ).toBeVisible();
  await closeHistory(page);
  await trash(page);
  await page.goto("/notes?note=" + source);
  await expect(
    body(page).getByRole("button", { name: "Missing note: Trail plan" }),
  ).toBeVisible();
  await page.getByText("Trash (1)", { exact: true }).click();
  await expect(page.getByText("Recently deleted notes")).toBeVisible();
  await page.getByRole("link", { name: /Trail plan/ }).click();
  expect(urlId(page)).toBe(target);
  await page.getByRole("button", { name: "Restore note", exact: true }).click();
  await expect(body(page)).toBeEditable();
  await expect(body(page)).toHaveText("Bring the map");
  const recovered = await readRecovery(page, [target]);
  expect(recovered.notes[0]?.marker).toMatchObject({
    state: "active",
    generation: 2,
  });
  expect(recovered.attachments).toHaveLength(3);
  expect(recovered.blobs).toHaveLength(2);
  await page
    .getByRole("region", { name: "Backlinks" })
    .getByRole("link", { name: "Trip notebook" })
    .click();
  await body(page).getByRole("link", { name: "Trail plan" }).click();
  expect(urlId(page)).toBe(target);

  await trash(page);
  await page
    .getByRole("button", { name: "Delete permanently", exact: true })
    .click();
  const confirmation = page.getByRole("dialog", {
    name: "Permanently delete note?",
  });
  await confirmation
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await expect(body(page)).toHaveText("Bring the map");
  await page
    .getByRole("button", { name: "Delete permanently", exact: true })
    .click();
  await confirmation
    .getByRole("button", { name: "Permanently delete note", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Note unavailable" }),
  ).toBeVisible();
  const deleted = await readRecovery(page, [target, source]);
  expect(deleted.notes[0]).toMatchObject({
    exists: false,
    versions: 0,
    updates: 0,
    marker: { state: "deleted", generation: 4 },
  });
  expect(deleted.notes[1]?.exists).toBe(true);
  expect(deleted.attachments).toHaveLength(1);
  expect(deleted.blobs.map((key) => (key as string[]).at(-1))).toEqual([
    "shared",
  ]);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Note unavailable" }),
  ).toBeVisible();
});

test("workspace retention ages history and Trash, keeps opted-in files and skips locked notes", async ({
  page,
}) => {
  await page.goto("/notes");
  const expired = await create(page, "Expired note", "Expire this note");
  await trash(page);
  const locked = await create(page, "Locked trashed note", "Restricted");
  const lockedVersions = await versions(page);
  await history(page)
    .getByRole("button", { name: "Save current version" })
    .click();
  await expect(lockedVersions).toBeVisible();
  await closeHistory(page);
  await trash(page);
  const recent = await create(page, "Recent deletion", "Keep recent Trash");
  await trash(page);
  const active = await create(page, "Current notes", "Newest content");
  await versions(page);
  await history(page)
    .getByRole("button", { name: "Save current version" })
    .click();
  await expect(
    history(page).getByRole("combobox", { name: "Saved versions" }),
  ).toBeVisible();
  await closeHistory(page);
  await seedFiles(page, [
    { note: expired, blob: "keep-file", id: "keep-attachment" },
  ]);

  await page.evaluate(
    async ({ expired, locked, active }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open("anice-workspace");
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      const tx = db.transaction(
        ["workspaces", "notes", "versions"],
        "readwrite",
      );
      const aging = Date.now() - 3 * 24 * 60 * 60 * 1000;
      const workspace = tx.objectStore("workspaces").get("personal");
      workspace.onsuccess = () => {
        const id: string = workspace.result.id;
        const notes = tx.objectStore("notes");
        for (const noteId of [expired, locked]) {
          const read = notes.get([id, noteId]);
          read.onsuccess = () =>
            notes.put({
              ...read.result,
              trashedAt: aging,
              ...(noteId === locked && { vaultState: "locked" }),
            });
        }
        for (const noteId of [active, locked]) {
          const rows = tx
            .objectStore("versions")
            .index("note")
            .openCursor([id, noteId]);
          rows.onsuccess = () => {
            const row = rows.result;
            if (row) {
              row.update({ ...row.value, createdAt: aging });
              row.continue();
            }
          };
        }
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
    { expired, locked, active },
  );

  await page.reload();
  await page
    .getByRole("button", { name: "Recovery settings", exact: true })
    .click();
  const settings = page.getByRole("dialog", { name: "Recovery settings" });
  await settings.getByLabel("Keep versions for (days)").fill("1");
  await settings.getByLabel("Keep notes in Trash for (days)").fill("1");
  await settings
    .getByLabel("Attachment cleanup on permanent deletion")
    .selectOption("keep");
  await settings.getByRole("button", { name: "Save and apply policy" }).click();
  await expect(
    settings.getByText(
      /Policy saved\. Removed 1 notes and [1-9]\d* versions\./,
    ),
  ).toBeVisible();
  await settings.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByText("Trash (1)", { exact: true })).toBeVisible();
  const result = await readRecovery(page, [expired, locked, recent, active]);
  expect(result.notes.map(({ exists }) => exists)).toEqual([
    false,
    true,
    true,
    true,
  ]);
  expect(result.notes[0]?.marker).toMatchObject({ state: "deleted" });
  expect(result.notes[1]?.versions).toBe(1);
  expect(result.notes[3]?.versions).toBe(0);
  expect(result.attachments).toHaveLength(0);
  expect(result.blobs.map((key) => (key as string[]).at(-1))).toEqual([
    "keep-file",
  ]);
  await page.goto("/notes?note=" + locked);
  await expect(
    page.getByRole("heading", { name: "Note unavailable" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Version history", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Recovery settings", exact: true })
    .click();
  await expect(
    settings.getByLabel("Keep notes in Trash for (days)"),
  ).toHaveValue("1");
});
