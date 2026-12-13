import { createServer, type Server } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import * as Y from "yjs";
import { expect, test, type Page } from "./workspace-fixture";

const body = (page: Page) => page.getByRole("textbox", { name: "Note body" });
const saved = (page: Page) =>
  page.getByText("Saved on device", { exact: true });
const title = (page: Page) => page.getByRole("textbox", { name: "Note title" });

async function createNote(page: Page, url = "/notes") {
  await page.goto(url);
  await page.getByRole("button", { name: "New note" }).click();
  await expect(body(page)).toBeEditable();
}

async function workerReady(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          (await navigator.serviceWorker.getRegistration())?.active?.state,
      ),
    )
    .toBe("activated");
}

test("a formatted note survives reload, an offline cold start and a second offline edit", async ({
  page,
  context,
}) => {
  await createNote(page);
  await title(page).fill("Night fieldwork");
  await page.getByRole("button", { name: "Bold" }).click();
  await page.keyboard.insertText("Saved on this device");
  await expect(body(page).locator("strong")).toHaveText("Saved on this device");
  await expect(saved(page)).toBeVisible();
  await expect(page.getByText("Synchronization off")).toBeVisible();
  await expect(
    page.getByText("Backup unverified for this revision"),
  ).toBeVisible();
  const url = page.url();
  await page.reload();
  await expect(title(page)).toHaveValue("Night fieldwork");
  await expect(body(page).locator("strong")).toHaveText("Saved on this device");
  await workerReady(page);
  const manifest = await page.evaluate(async () =>
    (await fetch("/manifest.webmanifest")).json(),
  );
  expect(manifest).toMatchObject({
    display: "standalone",
    start_url: "/",
    icons: [{ sizes: "192x192" }, { sizes: "512x512" }],
  });

  await page.close();
  await context.setOffline(true);
  const offline = await context.newPage();
  await offline.goto(url);
  await expect(body(offline)).toHaveText("Saved on this device");
  await body(offline).press("End");
  await offline.keyboard.insertText(" and edited offline");
  await expect(saved(offline)).toBeVisible();
  await offline.reload();
  await expect(body(offline)).toHaveText(
    "Saved on this device and edited offline",
  );
});

test("same-origin tabs merge independent note updates and keep a stable note address", async ({
  page,
  context,
}) => {
  await createNote(page);
  await body(page).fill("middle");
  await expect(saved(page)).toBeVisible();
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(body(other)).toHaveText("middle");
  await Promise.all([
    (async () => {
      await body(page).press("Home");
      await page.keyboard.insertText("first ");
    })(),
    (async () => {
      await body(other).press("End");
      await other.keyboard.insertText(" last");
    })(),
  ]);
  for (const tab of [page, other]) {
    await expect(saved(tab)).toBeVisible();
    await expect(body(tab)).toHaveText("first middle last");
  }
  await other.reload();
  await expect(body(other)).toHaveText("first middle last");
});

test("a quota failure at commit keeps a recoverable draft and retries the same changes", async ({
  page,
  context,
}) => {
  await createNote(page);
  await workerReady(page);
  await body(page).fill("Committed first");
  await expect(saved(page)).toBeVisible();

  await page.evaluate(() => {
    sessionStorage.setItem("fail-note-commit", "true");
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, key) {
      const operation = add.call(this, value, key);
      if (
        this.name === "updates" &&
        sessionStorage.getItem("fail-note-commit")
      ) {
        const transaction = this.transaction;
        operation.addEventListener("success", () => {
          Object.defineProperty(transaction, "error", {
            value: new DOMException(
              "Simulated exhausted storage",
              "QuotaExceededError",
            ),
          });
          transaction.abort();
        });
      }
      return operation;
    };
  });
  await body(page).fill("Unsaved but still in the editor");
  await expect(page.getByText("Save failed", { exact: true })).toBeVisible();
  await expect(page.getByText(/Browser storage is full/)).toBeVisible();
  await expect(body(page)).toHaveText("Unsaved but still in the editor");

  await page
    .getByRole("button", { name: "Command palette", exact: true })
    .click();
  const palette = page.getByRole("dialog", { name: "Command palette" });
  const search = palette.getByRole("combobox", {
    name: "Search notes or actions",
  });
  await search.fill("Committed first");
  await expect(palette.getByRole("listbox").getByRole("option")).toContainText(
    "Committed first",
  );
  await search.fill("Unsaved but still");
  await expect(
    palette.getByText("No matching notes or actions."),
  ).toBeVisible();
  await palette.getByRole("button", { name: "Close", exact: true }).click();

  const other = await context.newPage();
  await other.goto(page.url());
  await expect(body(other)).toHaveText("Committed first");

  await page.evaluate(() => sessionStorage.removeItem("fail-note-commit"));
  await page.getByRole("button", { name: "Retry save" }).click();
  await expect(saved(page)).toBeVisible();
  await expect(body(other)).toHaveText("Unsaved but still in the editor");
  await page.reload();
  await expect(body(page)).toHaveText("Unsaved but still in the editor");
});

test("a failed database migration rolls back and the previous note opens after retry", async ({
  page,
}) => {
  const doc = new Y.Doc();
  doc.getMap("metadata").set("title", "From the previous schema");
  const paragraph = new Y.XmlElement("paragraph");
  const text = new Y.XmlText();
  paragraph.insert(0, [text]);
  doc.getXmlFragment("body").insert(0, [paragraph]);
  text.insert(0, "Keep this original data");
  const bytes = Array.from(Y.encodeStateAsUpdate(doc));
  doc.destroy();
  await page.route("**/db-fixture", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Fixture</title>",
    }),
  );
  await page.goto("/db-fixture");
  await page.evaluate(async (snapshot) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("anice-workspace", 1);
      open.onerror = () => reject(open.error);
      open.onupgradeneeded = () => {
        const db = open.result;
        const ref = {
          workspaceId: "workspace-from-v1",
          noteId: "note-from-v1",
        };
        db.createObjectStore("workspaces").add(
          { id: ref.workspaceId },
          "personal",
        );
        db.createObjectStore("notes", {
          keyPath: ["workspaceId", "noteId"],
        }).add({ ...ref, createdAt: 1 });
        db.createObjectStore("updates", {
          keyPath: ["workspaceId", "noteId", "updateId"],
        }).add({
          ...ref,
          ref,
          bytes: new Uint8Array(snapshot),
          updateId: "original",
        });
        for (const name of ["records", "items", "blobs"])
          db.createObjectStore(name);
      };
      open.onsuccess = () => {
        open.result.close();
        resolve();
      };
    });
    sessionStorage.setItem("abort-migration", "true");
  }, bytes);
  await page.addInitScript(() => {
    const createIndex = IDBObjectStore.prototype.createIndex;
    IDBObjectStore.prototype.createIndex = function (name, key, options) {
      if (
        name === "note" &&
        sessionStorage.getItem("abort-migration") === "true"
      ) {
        throw new DOMException("Test migration interruption", "AbortError");
      }
      return createIndex.call(this, name, key, options);
    };
  });

  await page.goto("/notes?note=note-from-v1");
  await expect(page.getByRole("alert")).toContainText(
    "Workspace storage could not complete",
  );
  expect(
    await page.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const open = indexedDB.open("anice-workspace");
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const transaction = db.transaction(["notes", "updates"]);
            const result = {
              version: db.version,
              notesIndexCount:
                transaction.objectStore("notes").indexNames.length,
              updatesIndexCount:
                transaction.objectStore("updates").indexNames.length,
            };
            db.close();
            resolve(result);
          };
        }),
    ),
  ).toEqual({ version: 1, notesIndexCount: 0, updatesIndexCount: 0 });
  await page.evaluate(() => sessionStorage.removeItem("abort-migration"));
  await page.getByRole("button", { name: "Retry opening workspace" }).click();
  await expect(title(page)).toHaveValue("From the previous schema");
  await expect(body(page)).toHaveText("Keep this original data");
});

test("an installed update waits while an editor has an unsaved draft", async ({
  page,
}) => {
  const dist = resolve("dist");
  let nextVersion = false;
  const types: Record<string, string> = {
    ".js": "text/javascript",
    ".html": "text/html",
    ".css": "text/css",
    ".webmanifest": "application/manifest+json",
  };
  const server = createServer(async (request, response) => {
    const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
    const file = resolve(dist, "." + (extname(path) ? path : "/index.html"));
    if (!file.startsWith(dist + "/")) {
      response.writeHead(404).end();
      return;
    }
    try {
      const contents = await readFile(file);
      response.setHeader(
        "Content-Type",
        types[extname(file)] ?? "application/octet-stream",
      );
      if (path === "/sw.js" && nextVersion) {
        response.end(
          contents
            .toString()
            .replace(
              /const shellVersion = "([^"]+)"/,
              'const shellVersion = "$1-test-update"',
            ),
        );
      } else {
        response.end(contents);
      }
    } catch {
      response.writeHead(404).end();
    }
  });
  function close(server: Server) {
    server.closeAllConnections();
    return new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  }
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Update fixture has no TCP port.");
    await createNote(page, "http://127.0.0.1:" + address.port + "/notes");
    await workerReady(page);
    await page.reload();
    await expect(body(page)).toBeEditable();
    const originalVersion = await page.evaluate(
      async () => (await caches.keys())[0] ?? "",
    );
    await page.evaluate(() => {
      const add = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function (value, key) {
        if (this.name === "updates")
          throw new DOMException(
            "Fixture quota exhaustion",
            "QuotaExceededError",
          );
        return add.call(this, value, key);
      };
    });
    await body(page).fill("Keep this editor open");
    await expect(page.getByText("Save failed")).toBeVisible();
    nextVersion = true;
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration())?.update();
    });
    await expect(page.getByText(/Update ready/)).toBeVisible();
    await expect(body(page)).toHaveText("Keep this editor open");
    await expect(page.getByText("Save failed")).toBeVisible();
    expect(
      await page.evaluate(
        async (original) => ({
          waiting: Boolean(
            (await navigator.serviceWorker.getRegistration())?.waiting,
          ),
          originalCache: (await caches.keys()).includes(original),
        }),
        originalVersion,
      ),
    ).toEqual({ waiting: true, originalCache: true });
  } finally {
    await page.close({ runBeforeUnload: false });
    await close(server);
  }
});

test("a confirmed note file records the exact backed-up revision", async ({
  page,
}) => {
  await createNote(page);
  await body(page).fill("The file contains this revision");
  await expect(saved(page)).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(window, "showSaveFilePicker", {
      configurable: true,
      value: async () => ({
        createWritable: async () => ({
          write: async (file: Blob) => {
            const bytes = new Uint8Array(await file.arrayBuffer());
            sessionStorage.setItem(
              "test-file",
              JSON.stringify(Array.from(bytes)),
            );
          },
          close: async () => {
            sessionStorage.setItem("test-file-closed", "true");
          },
          abort: async () => {},
        }),
      }),
    });
  });
  await page.getByRole("button", { name: "Save note file" }).click();
  await expect(
    page.getByText("Current revision backed up as a note file"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save note file" }),
  ).toBeEnabled();
  const file = await page.evaluate(() => ({
    bytes: JSON.parse(sessionStorage.getItem("test-file")!) as number[],
    closed: sessionStorage.getItem("test-file-closed"),
  }));
  const doc = new Y.Doc();
  Y.applyUpdate(doc, new Uint8Array(file.bytes));
  expect(doc.getXmlFragment("body").toString()).toContain(
    "The file contains this revision",
  );
  expect(file.closed).toBe("true");
  doc.destroy();
  await page.reload();
  await expect(
    page.getByText("Current revision backed up as a note file"),
  ).toBeVisible();
  await body(page).fill("The revision changed");
  await expect(
    page.getByText("Backup unverified for this revision"),
  ).toBeVisible();
});

test("a real note keeps its route and content when switching themes on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await createNote(page);
  await body(page).fill("A working note across themes");
  await expect(saved(page)).toBeVisible();
  const url = page.url();
  const settings = page.getByRole("dialog", { name: "Settings", exact: true });
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  for (const style of [
    "expressive-dark",
    "professional-dark",
    "professional-light",
    "expressive-light",
  ]) {
    await settings.getByLabel("Workspace style").selectOption(style);
    await expect(page.locator(".local-note-body .tiptap")).toHaveText(
      "A working note across themes",
    );
    await expect(page).toHaveURL(url);
  }
  await settings.getByRole("button", { name: "Done" }).click();
  await expect(body(page)).toBeEditable();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
