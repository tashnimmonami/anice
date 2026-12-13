import { expect, test, type Page } from "./workspace-fixture";
import * as Y from "yjs";

const editor = (page: Page) => page.getByRole("textbox", { name: "Note body" });
const saved = (page: Page) =>
  page.getByText("Saved on device", { exact: true });

async function openNewNote(page: Page) {
  await page.goto("/notes");
  await page.getByRole("button", { name: "New note" }).click();
  await expect(editor(page)).toBeEditable();
}

test("quick creation, text formatting, counts, link and blocks persist across reload", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Quick capture" }).click();
  await page.getByRole("button", { name: "Create quick note" }).click();
  await expect(editor(page)).toBeEditable();
  await page
    .getByRole("textbox", { name: "Note title" })
    .fill("Formatting field guide");
  await editor(page).fill("Alpha beta");
  await expect(page.locator(".note-counts")).toHaveText(
    "2 words · 10 characters",
  );
  await editor(page).press("Control+a");
  await page.keyboard.press("Control+b");
  await page.getByRole("button", { name: "Italic" }).click();
  await page.getByRole("button", { name: "Underline" }).click();
  await page.getByRole("button", { name: "Strikethrough" }).click();
  await page
    .getByRole("combobox", { name: "Text color" })
    .selectOption("var(--note-ocean)");
  await page
    .getByRole("combobox", { name: "Text highlight" })
    .selectOption("var(--note-amber-highlight)");
  await editor(page).press("Control+Alt+k");
  const link = page.getByRole("dialog", { name: "Edit link" });
  await link
    .getByRole("textbox", { name: "Link address" })
    .fill("javascript:alert(1)");
  await link.getByRole("button", { name: "Apply link" }).click();
  await expect(link.getByRole("alert")).toContainText("complete http");
  await link
    .getByRole("textbox", { name: "Link address" })
    .fill("https://example.com/read");
  await link.getByRole("button", { name: "Apply link" }).click();

  const formatted = page.locator(".local-note-body .tiptap");
  await expect(formatted.locator("strong")).toHaveText("Alpha beta");
  await expect(formatted.locator("em")).toHaveText("Alpha beta");
  await expect(formatted.locator("u")).toHaveText("Alpha beta");
  await expect(formatted.locator("s")).toHaveText("Alpha beta");
  await expect(formatted.locator("mark")).toHaveAttribute(
    "data-color",
    "var(--note-amber-highlight)",
  );
  await expect(formatted.locator('span[style*="--note-ocean"]')).toHaveText(
    "Alpha beta",
  );
  await expect(formatted.locator("a")).toHaveAttribute(
    "href",
    "https://example.com/read",
  );

  await page.getByRole("combobox", { name: "Block style" }).selectOption("1");
  await expect(formatted.locator("h1")).toHaveText("Alpha beta");
  await formatted.locator("h1").click();
  await page.getByRole("combobox", { name: "Block style" }).selectOption("3");
  await expect(formatted.locator("h3")).toHaveText("Alpha beta");
  await formatted.locator("h3").click();
  await page.getByRole("combobox", { name: "Block style" }).selectOption("0");
  await expect(
    formatted.locator("p").filter({ hasText: "Alpha beta" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Bullet list" }).click();
  await expect(formatted.locator("ul li")).toHaveText("Alpha beta");
  await page.getByRole("button", { name: "Numbered list" }).click();
  await expect(formatted.locator("ol li")).toHaveText("Alpha beta");
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Note title" })).toHaveValue(
    "Formatting field guide",
  );
  await expect(formatted.locator("ol li a")).toHaveAttribute(
    "href",
    "https://example.com/read",
  );
  await expect(formatted.locator("mark")).toHaveAttribute(
    "data-color",
    "var(--note-amber-highlight)",
  );

  const previous = page.url();
  await page.keyboard.press("Control+Alt+n");
  await expect(page).not.toHaveURL(previous);
  await expect(page.getByRole("textbox", { name: "Note title" })).toBeFocused();
});

test.describe("touch viewport", () => {
  test.use({ hasTouch: true, viewport: { width: 375, height: 720 } });
  test("undo, redo, pasted HTML and focus mode work in a narrow touch layout", async ({
    page,
  }) => {
    await openNewNote(page);
    await editor(page).fill("Undo this");
    await expect(saved(page)).toBeVisible();
    await editor(page).press("Control+z");
    await expect(editor(page)).toHaveText("");
    await editor(page).press("Control+Shift+z");
    await expect(editor(page)).toHaveText("Undo this");

    await editor(page).press("Control+a");
    await editor(page).evaluate((element) => {
      const data = new DataTransfer();
      data.setData(
        "text/html",
        '<h2>Paste title</h2><p><b>Kept</b> <a href="javascript:alert(1)">plain link</a><img src="https://example.com/remote.png"></p>',
      );
      element.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: data,
        }),
      );
    });
    const formatted = page.locator(".local-note-body .tiptap");
    await expect(formatted.locator("h2")).toHaveText("Paste title");
    await expect(formatted.locator("strong")).toHaveText("Kept");
    await expect(formatted.locator("a, img")).toHaveCount(0);
    await expect(formatted).toContainText("plain link");
    await expect(saved(page)).toBeVisible();

    await formatted.locator("strong").evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      getSelection()?.removeAllRanges();
      getSelection()?.addRange(range);
    });
    await page.getByRole("button", { name: "Focus mode" }).tap();
    await expect(
      page.getByRole("navigation", { name: "Workspace" }),
    ).toBeHidden();
    await expect(editor(page)).toContainText("Paste title");
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("navigation", { name: "Workspace" }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(375);
  });
});

test("delete moves a note to durable Trash and Restore reopens the same note", async ({
  page,
}) => {
  await openNewNote(page);
  const address = page.url();
  await page.getByRole("textbox", { name: "Note title" }).fill("Keep in Trash");
  await editor(page).fill("This body can be restored");
  await expect(saved(page)).toBeVisible();
  await page.getByRole("button", { name: "Delete note" }).click();
  await page.getByRole("button", { name: "Move to Trash" }).click();
  await expect(page.getByText("This note is in Trash.")).toBeVisible();
  await expect(editor(page)).toHaveAttribute("contenteditable", "false");
  await page.reload();
  await expect(page.getByText("Trash (1)", { exact: true })).toBeVisible();
  await expect(editor(page)).toHaveAttribute("contenteditable", "false");
  await page.getByRole("button", { name: "Restore note" }).click();
  await expect(page).toHaveURL(address);
  await expect(editor(page)).toBeEditable();
  await expect(editor(page)).toHaveText("This body can be restored");
  await page.goto("/notes");
  await expect(page.getByRole("link", { name: "Keep in Trash" })).toBeVisible();
});

test("an interrupted write is recovered from this tab after reload", async ({
  page,
}) => {
  await openNewNote(page);
  await editor(page).fill("Last committed revision");
  await expect(saved(page)).toBeVisible();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, key) {
      if (this.name === "updates")
        throw new DOMException(
          "Simulated interrupted save",
          "QuotaExceededError",
        );
      return original.call(this, value, key);
    };
  });
  await editor(page).fill("Recovered after interrupted editing");
  await expect(page.getByText("Save failed", { exact: true })).toBeVisible();
  page.on("dialog", (dialog) => dialog.accept());
  await page.reload();
  await expect(editor(page)).toHaveText("Recovered after interrupted editing");
  await expect(page.getByText("Recovered edits from this tab.")).toBeVisible();
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(editor(page)).toHaveText("Recovered after interrupted editing");
});

test("an unsupported block arriving in an open note remains intact across reload", async ({
  page,
}) => {
  await openNewNote(page);
  await editor(page).fill("A supported paragraph");
  await expect(saved(page)).toBeVisible();
  const noteId = new URL(page.url()).searchParams.get("note");
  if (!noteId) throw new Error("A saved note must have a stable address.");

  const foreign = new Y.Doc();
  const block = new Y.XmlElement("futureWidget");
  const content = new Y.XmlText();
  foreign.getXmlFragment("body").insert(0, [block]);
  block.setAttribute("futureSetting", "keep this attribute");
  block.insert(0, [content]);
  content.insert(0, "Preserve the future widget");
  const bytes = Array.from(Y.encodeStateAsUpdate(foreign));
  foreign.destroy();

  await page.evaluate(
    async ({ noteId, bytes }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const operation = indexedDB.open("anice-workspace");
        operation.onsuccess = () => resolve(operation.result);
        operation.onerror = () => reject(operation.error);
      });
      const transaction = db.transaction(
        ["workspaces", "updates"],
        "readwrite",
      );
      const read = transaction.objectStore("workspaces").get("personal");
      read.onsuccess = () => {
        const workspaceId: string = read.result.id;
        transaction.objectStore("updates").add({
          workspaceId,
          noteId,
          ref: { workspaceId, noteId },
          bytes: new Uint8Array(bytes),
          updateId: "future-widget",
        });
      };
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
      });
      db.close();
      const channel = new BroadcastChannel("anice-workspace");
      channel.postMessage("updates");
      channel.close();
    },
    { noteId, bytes },
  );

  await expect(page.getByText("Read-only compatibility mode.")).toBeVisible();
  await expect(page.getByLabel("Available note text")).toContainText(
    "Preserve the future widget",
  );
  await expect(
    page.getByRole("textbox", { name: "Note title" }),
  ).not.toBeEditable();
  await page.reload();
  await expect(page.getByText("Read-only compatibility mode.")).toBeVisible();
  await expect(page.getByLabel("Available note text")).toContainText(
    "Preserve the future widget",
  );
  const persisted = await page.evaluate(async (noteId) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const operation = indexedDB.open("anice-workspace");
      operation.onsuccess = () => resolve(operation.result);
      operation.onerror = () => reject(operation.error);
    });
    const transaction = db.transaction(["workspaces", "updates"]);
    const result = await new Promise<number[]>((resolve, reject) => {
      const read = transaction.objectStore("workspaces").get("personal");
      read.onsuccess = () => {
        const update = transaction
          .objectStore("updates")
          .get([read.result.id, noteId, "future-widget"]);
        update.onsuccess = () => resolve(Array.from(update.result.bytes));
      };
      transaction.onabort = () => reject(transaction.error);
    });
    db.close();
    return result;
  }, noteId);
  expect(persisted).toEqual(bytes);
  const older = await page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const open = indexedDB.open("anice-workspace", 6);
        open.onerror = () => resolve(open.error?.name ?? "");
        open.onsuccess = () => {
          open.result.close();
          resolve("opened");
        };
      }),
  );
  expect(older).toBe("VersionError");
});

test("a long note reopens at the same selection and scroll position", async ({
  page,
}) => {
  await openNewNote(page);
  const lines = Array.from(
    { length: 240 },
    (_, index) => "Field entry " + index + " records text for the long note.",
  );
  await editor(page).evaluate((element, content) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", content.join("\n"));
    element.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData,
      }),
    );
  }, lines);
  await expect(saved(page)).toBeVisible();
  const passage = page
    .locator(".local-note-body p")
    .filter({ hasText: "Field entry 150 records" });
  await passage.evaluate((element) => {
    element.scrollIntoView({ block: "center" });
    const text = element.firstChild!;
    getSelection()?.setBaseAndExtent(text, 6, text, 15);
  });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const stored = Object.keys(sessionStorage).find((key) =>
          key.startsWith("anice.note-position"),
        );
        return stored
          ? Number(JSON.parse(sessionStorage.getItem(stored)!).scroll)
          : 0;
      }),
    )
    .toBeGreaterThan(1000);
  const before = await page.evaluate(() => ({
    scroll: window.scrollY,
    text: getSelection()?.toString(),
  }));
  expect(before.text).toBe("entry 150");
  await page.reload();
  await expect(passage).toBeInViewport();
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString()))
    .toBe(before.text);
  expect(
    Math.abs((await page.evaluate(() => window.scrollY)) - before.scroll),
  ).toBeLessThan(30);
  await expect(
    page.locator(".local-note-body p").getByText(/Field entry 239/),
  ).toBeAttached();
});

test("find and replace reviews literal matches, preserves formatting and can be undone offline", async ({
  page,
  context,
}) => {
  await openNewNote(page);
  const bold = page.getByRole("button", { name: "Bold", exact: true });
  await editor(page).click();
  await bold.click();
  await page.keyboard.insertText("Alpha");
  await bold.click();
  await page.keyboard.insertText(" alpha [alpha]");
  await expect(editor(page).locator("strong")).toHaveText("Alpha");
  await expect(saved(page)).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);

  await editor(page).press("Control+f");
  const find = page.getByRole("region", { name: "Find in note", exact: true });
  const query = find.getByRole("textbox", { name: "Find in body" });
  await expect(query).toBeFocused();
  await query.fill("[alpha]");
  await expect(find.getByRole("status")).toHaveText("Match 1 of 1");
  await query.fill("Alpha alpha");
  await expect(find.getByRole("status")).toHaveText("Match 1 of 1");
  await query.fill("alpha");
  await expect(find.getByRole("status")).toHaveText("Match 1 of 3");
  await find.getByRole("button", { name: "Next match" }).click();
  await expect(find.getByRole("status")).toHaveText("Match 2 of 3");
  await expect(editor(page).locator(".note-find-match")).toHaveText("alpha");

  const previewButton = find.getByRole("button", {
    name: "Preview replace all",
  });
  const preview = page.getByRole("dialog", { name: "Preview replacements" });
  await find.getByRole("textbox", { name: "Replace with" }).fill("beta");
  await previewButton.click();
  await expect(preview.getByRole("listitem")).toHaveCount(3);
  await expect(preview.getByRole("listitem").first()).toContainText(
    "Before Alpha",
  );
  await expect(preview.getByRole("listitem").first()).toContainText(
    "After beta",
  );
  await preview.getByRole("button", { name: "Cancel" }).click();
  await expect(editor(page)).toHaveText("Alpha alpha [alpha]");

  await previewButton.click();
  await preview.getByRole("button", { name: "Apply replacements" }).click();
  await expect(editor(page)).toHaveText("beta beta [beta]");
  await expect(editor(page).locator("strong")).toHaveText("beta");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(editor(page)).toHaveText("Alpha alpha [alpha]");

  await find.getByRole("checkbox", { name: "Match case" }).check();
  await expect(find.getByRole("status")).toHaveText("Match 1 of 2");
  await find.getByRole("textbox", { name: "Replace with" }).fill("");
  await find
    .getByRole("button", { name: "Replace match", exact: true })
    .click();
  await expect(editor(page)).toHaveText("Alpha [alpha]");
  await query.press("Escape");
  await expect(find).toBeHidden();
  await expect(editor(page).locator(".note-find-match")).toHaveCount(0);
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(editor(page)).toHaveText("Alpha [alpha]");
});

test("a change in another tab invalidates a reviewed bulk replacement", async ({
  page,
  context,
}) => {
  await openNewNote(page);
  const initial = Array<string>(22).fill("rose").join(" ");
  await editor(page).fill(initial);
  await expect(saved(page)).toBeVisible();
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(editor(other)).toHaveText(initial);

  await page
    .getByRole("button", { name: "Find and replace", exact: true })
    .click();
  const panel = page.getByRole("region", { name: "Find in note", exact: true });
  await panel.getByRole("textbox", { name: "Find in body" }).fill("rose");
  await panel.getByRole("textbox", { name: "Replace with" }).fill("iris");
  await panel.getByRole("button", { name: "Preview replace all" }).click();
  const preview = page.getByRole("dialog", { name: "Preview replacements" });
  await expect(preview.getByRole("listitem")).toHaveCount(20);
  await preview.getByRole("button", { name: "Next page" }).click();
  await expect(preview.getByRole("listitem")).toHaveCount(2);

  await editor(other).press("Control+End");
  await other.keyboard.insertText(" rose");
  await expect(saved(other)).toBeVisible();
  await expect(preview.getByRole("alert")).toContainText("The note changed.");
  await expect(
    preview.getByRole("button", { name: "Apply replacements" }),
  ).toBeDisabled();
  await preview.getByRole("button", { name: "Cancel" }).click();
  await expect(editor(page)).toHaveText(initial + " rose");
  await panel.getByRole("button", { name: "Preview replace all" }).click();
  await preview.getByRole("button", { name: "Next page" }).click();
  await expect(preview.getByRole("listitem")).toHaveCount(3);
  await preview.getByRole("button", { name: "Apply replacements" }).click();
  await expect(editor(other)).toHaveText(
    Array<string>(23).fill("iris").join(" "),
  );
});
