import * as Y from "yjs";
import { expect, test } from "./workspace-fixture";

test("local search responds across 500 notes and excludes locked records and workspaces", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  const scope = palette.getByLabel("Search workspace");
  await page
    .getByRole("button", { name: "Command palette", exact: true })
    .click();
  await expect(scope.locator("option:checked")).toHaveText(
    "Personal workspace",
  );
  const personal = await scope.inputValue();
  await page.keyboard.press("Escape");

  const notes = Array.from({ length: 500 }, (_, index) => {
    const special = index >= 494;
    const workspaceId =
      index === 498
        ? "field-workspace"
        : index === 499
          ? "private-workspace"
          : personal;
    const note = {
      workspaceId,
      locationWorkspaceId: workspaceId,
      noteId: "fixture-note-" + index,
      createdAt: index + 1,
      ...(index === 494 && {
        containerId: "public-folder",
        tags: ["northstar"],
      }),
      ...(index === 495 && { vaultState: "locked" }),
      ...(index === 496 && { containerId: "nested-folder" }),
      ...(index === 497 && { trashedAt: 1 }),
    };
    const title =
      new Map([
        [494, "Trail map"],
        [495, "Locked note"],
        [496, "Nested private note"],
        [497, "Trashed page"],
        [498, "Field map"],
        [499, "Vault map"],
      ]).get(index) ?? "Archive entry " + index;
    const doc = new Y.Doc();
    try {
      doc.getMap("metadata").set("title", title);
      const paragraph = new Y.XmlElement("paragraph");
      const body = new Y.XmlText();
      doc.getXmlFragment("body").insert(0, [paragraph]);
      paragraph.insert(0, [body]);
      body.insert(
        0,
        special
          ? "compass point"
          : (
              "Surveyed landmarks, trees and local terrain on route " +
              index +
              ". "
            ).repeat(12),
      );
      return { note, bytes: Array.from(Y.encodeStateAsUpdate(doc)) };
    } finally {
      doc.destroy();
    }
  });

  await page.evaluate(
    async ({ personal, notes }) => {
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
        const completed = new Promise<void>((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onabort = () => reject(transaction.error);
        });
        const workspaces = transaction.objectStore("workspaces");
        workspaces.add(
          { id: "field-workspace", name: "Field work" },
          "field-workspace",
        );
        workspaces.add(
          {
            id: "private-workspace",
            name: "Private vault",
            vaultState: "locked",
          },
          "private-workspace",
        );
        const items = transaction.objectStore("items");
        for (const folder of [
          { id: "public-folder", name: "Expeditions" },
          {
            id: "locked-folder",
            name: "Expeditions private",
            vaultState: "locked",
          },
          {
            id: "nested-folder",
            name: "Expeditions nested",
            parentId: "locked-folder",
          },
        ]) {
          items.add({ kind: "folder", ...folder }, [
            personal,
            "folder",
            folder.id,
          ]);
        }
        const records = transaction.objectStore("notes");
        const updates = transaction.objectStore("updates");
        for (const { note, bytes } of notes) {
          records.add(note);
          const ref = { noteId: note.noteId, workspaceId: note.workspaceId };
          updates.add({
            ...ref,
            ref,
            updateId: "initial",
            bytes: new Uint8Array(bytes),
          });
        }
        await completed;
      } finally {
        db.close();
      }
    },
    { personal, notes },
  );

  await page.keyboard.press("Control+k");
  await expect(scope.locator("option:checked")).toHaveText(
    "Personal workspace",
  );
  await expect(scope.locator("option")).toHaveCount(2);
  await expect(
    scope.locator("option").filter({ hasText: "Field work" }),
  ).toHaveCount(1);
  const query = palette.getByRole("combobox", {
    name: "Search notes or actions",
  });
  const results = palette.getByRole("listbox").getByRole("option");
  const coldStart = performance.now();
  await query.fill("compass");
  await expect(results).toHaveText([/Trail map/], { timeout: 4000 });
  const coldMs = performance.now() - coldStart;

  const warmStart = performance.now();
  await query.fill("arc");
  await query.fill("exp");
  await query.fill("northstar");
  await expect(results).toHaveText([/Trail map/], { timeout: 1000 });
  const warmMs = performance.now() - warmStart;
  await query.fill("expeditions");
  await expect(results).toHaveText([/^Expeditions/, /Trail map/]);
  await query.fill("trail map");
  await expect(results).toHaveText([/Trail map/]);
  await scope.selectOption({ label: "Field work" });
  await query.fill("compass");
  await expect(results).toHaveText([/Field map/]);
  await testInfo.attach("search-timing", {
    body: JSON.stringify({
      notes: notes.length,
      coldMs: Math.round(coldMs),
      warmMs: Math.round(warmMs),
    }),
    contentType: "application/json",
  });
});
