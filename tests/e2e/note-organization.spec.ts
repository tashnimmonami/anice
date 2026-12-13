import { expect, test, type Page } from "./workspace-fixture";

const library = (page: Page) =>
  page.getByRole("region", { name: "Notes", exact: true });
const noteTitle = (page: Page) =>
  page.getByRole("textbox", { name: "Note title", exact: true });
const body = (page: Page) =>
  page.getByRole("textbox", { name: "Note body", exact: true });
const workspacePicker = (page: Page) =>
  page.getByRole("combobox", { name: "Workspace", exact: true });
const saved = (page: Page) =>
  page.getByText("Saved on device", { exact: true });

async function expand(page: Page, title: string) {
  const summary = page.locator("summary").getByText(title, { exact: true });
  if (!(await summary.evaluate((element) => element.closest("details")?.open)))
    await summary.click();
}

async function createNote(page: Page, title: string, content: string) {
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await expect(noteTitle(page)).toHaveValue("Untitled note");
  await noteTitle(page).fill(title);
  await body(page).fill(content);
  await expect(saved(page)).toBeVisible();
  return new URL(page.url()).searchParams.get("note")!;
}

async function workspace(page: Page, name: string) {
  await page
    .getByRole("button", { name: "New workspace", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "New workspace",
    exact: true,
  });
  await dialog.getByRole("textbox", { name: "Workspace name" }).fill(name);
  await dialog
    .getByRole("button", { name: "Create workspace", exact: true })
    .click();
  await expect(workspacePicker(page).locator("option:checked")).toHaveText(
    name,
  );
}

async function collection(
  page: Page,
  kind: "notebook" | "folder",
  name: string,
) {
  await expand(page, "Manage collections");
  await page.getByRole("button", { name: "New " + kind, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New " + kind, exact: true });
  await dialog
    .getByRole("textbox", {
      name: kind === "notebook" ? "Notebook name" : "Folder name",
    })
    .fill(name);
  await dialog
    .getByRole("button", { name: "Create " + kind, exact: true })
    .click();
  await expect(
    library(page).getByRole("heading", { name, exact: true }),
  ).toBeVisible();
}

async function choose(page: Page, label: string) {
  await library(page).getByRole("button", { name: label, exact: true }).click();
}

test("nested collections, cross-workspace bulk moves and backlinks preserve stable note IDs", async ({
  page,
}) => {
  test.setTimeout(55000);
  await page.goto("/notes");
  await workspace(page, "Research");
  await page.getByRole("button", { name: "Rename workspace" }).click();
  const renameWorkspace = page.getByRole("dialog", {
    name: "Rename workspace",
  });
  await renameWorkspace
    .getByRole("textbox", { name: "Workspace name" })
    .fill("Lab");
  await renameWorkspace
    .getByRole("button", { name: "Save workspace name" })
    .click();
  await expect(workspacePicker(page).locator("option:checked")).toHaveText(
    "Lab",
  );

  await collection(page, "notebook", "Reports");
  await collection(page, "folder", "Sessions");
  await collection(page, "folder", "Winter");
  await page
    .getByRole("button", { name: "Rename collection", exact: true })
    .click();
  const rename = page.getByRole("dialog", { name: "Rename collection" });
  await rename
    .getByRole("textbox", { name: "Collection name" })
    .fill("Fieldwork");
  await rename.getByRole("button", { name: "Save collection name" }).click();
  await expect(
    library(page).getByRole("heading", { name: "Fieldwork" }),
  ).toBeVisible();
  const ids = {
    alpha: await createNote(page, "Alpha", "Original report #shared"),
    beta: await createNote(page, "Beta", "Source report"),
  };

  await body(page).press("End");
  await page.getByRole("button", { name: "Link", exact: true }).click();
  const link = page.getByRole("dialog", { name: "Edit link" });
  await link
    .getByRole("combobox", { name: "Link to local note" })
    .selectOption({ label: "Alpha" });
  await link.getByRole("button", { name: "Apply link" }).click();
  await expect(page.locator(".tiptap a")).toHaveAttribute(
    "href",
    "/notes?note=" + ids.alpha,
  );
  await expect(saved(page)).toBeVisible();

  await workspace(page, "Projects");
  await collection(page, "notebook", "Destination");
  await workspacePicker(page).selectOption({ label: "Lab" });
  await choose(page, "Notebook · Reports");
  await expect(
    library(page).getByRole("link", { name: "Alpha", exact: true }),
  ).toBeVisible();
  await expect(
    library(page).getByRole("link", { name: "Beta", exact: true }),
  ).toBeVisible();
  await library(page).getByRole("button", { name: "Select notes" }).click();
  await library(page).getByRole("checkbox", { name: "Select Alpha" }).check();
  await library(page).getByRole("checkbox", { name: "Select Beta" }).check();
  await library(page)
    .getByRole("button", { name: "Move selected notes" })
    .click();
  const move = page.getByRole("dialog", { name: "Move selected notes" });
  await move
    .getByRole("combobox", { name: "Destination workspace" })
    .selectOption({ label: "Projects" });
  await move
    .getByRole("combobox", { name: "Destination collection" })
    .selectOption({ label: "Destination" });
  await move.getByRole("button", { name: "Move 2 notes" }).click();
  await expect(
    library(page).getByRole("link", { name: "Alpha", exact: true }),
  ).toHaveCount(0);

  await page.goto("/notes?note=" + ids.alpha);
  await expect(workspacePicker(page).locator("option:checked")).toHaveText(
    "Projects",
  );
  await expect(noteTitle(page)).toHaveValue("Alpha");
  await noteTitle(page).fill("Renamed Alpha");
  await expect(saved(page)).toBeVisible();
  const backlinks = page.getByRole("region", { name: "Backlinks" });
  await backlinks.getByRole("link", { name: "Beta", exact: true }).click();
  await expect(noteTitle(page)).toHaveValue("Beta");
  await expect(page.locator(".tiptap a")).toHaveAttribute(
    "href",
    "/notes?note=" + ids.alpha,
  );
  expect(new URL(page.url()).searchParams.get("note")).toBe(ids.beta);

  await page.reload();
  await choose(page, "Notebook · Destination");
  await expect(
    library(page).getByRole("link", { name: "Renamed Alpha", exact: true }),
  ).toBeVisible();
  await expect(
    library(page).getByRole("link", { name: "Beta", exact: true }),
  ).toBeVisible();
  await expand(page, "Manage collections");
  await page.getByRole("button", { name: "Delete collection?" }).click();
  await page
    .getByRole("dialog", { name: "Delete collection?" })
    .getByRole("button", { name: "Delete notebook" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Delete collection?" }).getByRole("alert"),
  ).toContainText("Move its notes");
});

test("tags, smart filters, favorites, archive and gallery sorting use persisted notes", async ({
  page,
}) => {
  test.setTimeout(55000);
  await page.goto("/notes");
  await createNote(page, "Zulu", "Field record #systems");
  await createNote(page, "Alpha", "Archive candidate");
  await expand(page, "Organize note");
  await page
    .getByRole("textbox", { name: "Note tags" })
    .fill("Systems, Research");
  await page.getByRole("button", { name: "Save tags" }).click();
  await expect(
    library(page).getByRole("button", { name: "#research", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Favorite", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Favorite", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Pin note", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pin note", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await choose(page, "Favorites");
  await expect(
    library(page).getByRole("link", { name: "Alpha", exact: true }),
  ).toBeVisible();
  await expect(
    library(page).getByRole("link", { name: "Zulu", exact: true }),
  ).toHaveCount(0);
  await choose(page, "Pinned");
  await expect(
    library(page).getByRole("link", { name: "Alpha", exact: true }),
  ).toBeVisible();
  await choose(page, "#systems");
  await expect(
    library(page).getByRole("link", { name: "Zulu", exact: true }),
  ).toBeVisible();
  await expect(
    library(page).getByRole("link", { name: "Alpha", exact: true }),
  ).toBeVisible();

  await expand(page, "Manage collections");
  await page
    .getByRole("button", { name: "New smart folder", exact: true })
    .click();
  const smart = page.getByRole("dialog", { name: "New smart folder" });
  await smart
    .getByRole("textbox", { name: "Smart folder name" })
    .fill("Research favorites");
  await smart
    .getByRole("textbox", { name: "Filter tags" })
    .fill("systems, research");
  await smart.getByRole("checkbox", { name: "Favorite", exact: true }).check();
  await smart.getByLabel("From date").fill("2000-01-01");
  await smart.getByLabel("Through date").fill("2099-12-31");
  await smart.getByRole("button", { name: "Save smart folder" }).click();
  await expect(
    library(page).getByRole("heading", { name: "Research favorites" }),
  ).toBeVisible();
  await expect(library(page).locator(".note-card-title")).toHaveText(["Alpha"]);
  await page.reload();
  await expect(library(page).locator(".note-card-title")).toHaveText(["Alpha"]);
  await library(page).getByRole("link", { name: "Alpha", exact: true }).click();
  await expand(page, "Organize note");
  await page.getByRole("textbox", { name: "Note tags" }).fill("Systems");
  await page.getByRole("button", { name: "Save tags" }).click();
  await expect(library(page).locator(".note-card-title")).toHaveCount(0);
  await page.reload();
  await expect(
    library(page).getByRole("heading", { name: "Research favorites" }),
  ).toBeVisible();
  await expect(library(page).locator(".note-card-title")).toHaveCount(0);
  await expect(
    library(page).getByRole("button", { name: "#research", exact: true }),
  ).toHaveCount(0);
  await expand(page, "Manage collections");
  await page
    .getByRole("button", { name: "Edit smart folder", exact: true })
    .click();
  const edit = page.getByRole("dialog", { name: "Edit smart folder" });
  await edit
    .getByRole("combobox", { name: "Tag matching" })
    .selectOption("any");
  await edit.getByRole("checkbox", { name: "Favorite", exact: true }).uncheck();
  await edit
    .getByRole("combobox", { name: "Date field" })
    .selectOption("created");
  await edit.getByRole("button", { name: "Save smart folder" }).click();
  await expect(library(page).locator(".note-card-title")).toHaveText([
    "Alpha",
    "Zulu",
  ]);

  await library(page).getByRole("link", { name: "Alpha", exact: true }).click();
  await expand(page, "Organize note");
  await page.getByRole("button", { name: "Archive note", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Unarchive note", exact: true }),
  ).toBeVisible();
  await choose(page, "All notes");
  await expect(library(page).locator(".note-card-title")).toHaveText(["Zulu"]);
  await choose(page, "Archive");
  await library(page).getByRole("link", { name: "Alpha", exact: true }).click();
  await expand(page, "Organize note");
  await page
    .getByRole("button", { name: "Unarchive note", exact: true })
    .click();
  await expect(library(page).locator(".note-card-title")).toHaveCount(0);
  await expand(page, "Organize note");
  await page.getByRole("button", { name: "Duplicate note" }).click();
  await expect(noteTitle(page)).toHaveValue("Alpha copy");
  await expect(body(page)).toHaveText("Archive candidate");
  await choose(page, "All notes");
  await expand(page, "View and sort");
  await library(page)
    .getByRole("combobox", { name: "Note view" })
    .selectOption("gallery");
  await library(page)
    .getByRole("combobox", { name: "Sort notes" })
    .selectOption("title");
  await library(page)
    .getByRole("combobox", { name: "Sort direction" })
    .selectOption("ascending");
  await expect(library(page).locator(".note-card-title")).toHaveText([
    "Alpha",
    "Alpha copy",
    "Zulu",
  ]);
  await expect(
    library(page).locator('[data-note-view="gallery"]'),
  ).toBeVisible();
  await expect(library(page).locator(".note-card-excerpt").first()).toHaveText(
    "Archive candidate",
  );
  await page.reload();
  await expect(
    library(page).locator('[data-note-view="gallery"]'),
  ).toBeVisible();
  await expect(library(page).locator(".note-card-title")).toHaveText([
    "Alpha",
    "Alpha copy",
    "Zulu",
  ]);
  await expand(page, "View and sort");
  await library(page)
    .getByRole("checkbox", { name: "Pinned notes first" })
    .uncheck();
  await library(page)
    .getByRole("combobox", { name: "Sort notes" })
    .selectOption("created");
  await expect(library(page).locator(".note-card-title")).toHaveText([
    "Zulu",
    "Alpha",
    "Alpha copy",
  ]);
  await library(page).getByRole("link", { name: "Zulu", exact: true }).click();
  await body(page).fill("Latest edited note #systems");
  await expect(saved(page)).toBeVisible();
  await expand(page, "View and sort");
  await library(page)
    .getByRole("combobox", { name: "Sort notes" })
    .selectOption("modified");
  await library(page)
    .getByRole("combobox", { name: "Sort direction" })
    .selectOption("descending");
  await expect(library(page).locator(".note-card-title").first()).toHaveText(
    "Zulu",
  );
  await choose(page, "Smart folder · Research favorites");
  await expand(page, "Manage collections");
  await library(page)
    .getByRole("button", { name: "Delete collection?" })
    .click();
  const remove = page.getByRole("dialog", { name: "Delete collection?" });
  await remove.getByRole("button", { name: "Delete smart folder" }).click();
  await expect(
    library(page).getByRole("button", {
      name: "Smart folder · Research favorites",
    }),
  ).toHaveCount(0);
  await expect(library(page).locator(".note-card-title")).toHaveCount(3);
});

test("daily notes, built-in templates and reusable saved templates persist", async ({
  page,
}) => {
  test.setTimeout(55000);
  await page.goto("/notes");
  const today = page.getByRole("button", { name: "Today’s note", exact: true });
  await today.click();
  await expect(noteTitle(page)).toHaveValue(/Daily note/);
  const id = new URL(page.url()).searchParams.get("note");
  await body(page).fill("Remember this day");
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await today.click();
  expect(new URL(page.url()).searchParams.get("note")).toBe(id);
  await expect(body(page)).toHaveText("Remember this day");

  for (const [template, heading] of [
    ["Lecture", "Topic and objectives"],
    ["Meeting", "Agenda"],
    ["Journal", "Reflection"],
    ["Project", "Milestones"],
    ["Engineering documentation", "Verification"],
  ]) {
    await page
      .getByRole("button", { name: "New from template", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "New from template" });
    await dialog
      .getByRole("combobox", { name: "Note template" })
      .selectOption({ label: template });
    await dialog.getByRole("button", { name: "Create from template" }).click();
    await expect(
      page
        .locator(".tiptap")
        .getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
  }
  await expand(page, "Organize note");
  await page.getByRole("button", { name: "Save as template" }).click();
  const saveTemplate = page.getByRole("dialog", { name: "Save as template" });
  await saveTemplate
    .getByRole("textbox", { name: "Template name" })
    .fill("Engineering runbook");
  await saveTemplate.getByRole("button", { name: "Save template" }).click();
  await expect(saveTemplate).toBeHidden();
  await page.reload();
  await page
    .getByRole("button", { name: "New from template", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "New from template" });
  await dialog
    .getByRole("combobox", { name: "Note template" })
    .selectOption({ label: "Engineering runbook" });
  await dialog.getByRole("button", { name: "Create from template" }).click();
  await expect(noteTitle(page)).toHaveValue("Engineering runbook");
  await expect(
    page.locator(".tiptap").getByRole("heading", { name: "Verification" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "New from template", exact: true })
    .click();
  await dialog
    .getByRole("combobox", { name: "Note template" })
    .selectOption({ label: "Engineering runbook" });
  await dialog
    .getByRole("button", { name: "Remove saved template", exact: true })
    .click();
  await expect(
    dialog.getByRole("option", { name: "Engineering runbook", exact: true }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(noteTitle(page)).toHaveValue("Engineering runbook");
  await workspace(page, "Another daybook");
  await today.click();
  await expect(noteTitle(page)).toHaveValue(/Daily note/);
  expect(new URL(page.url()).searchParams.get("note")).not.toBe(id);
  await workspacePicker(page).selectOption({ label: "Personal workspace" });
  await today.click();
  await expect(body(page)).toHaveText("Remember this day");
  expect(new URL(page.url()).searchParams.get("note")).toBe(id);
});

test("Inbox captures text and links in the chosen workspace, then clears through organization", async ({
  page,
}) => {
  await page.goto("/notes");
  await workspace(page, "Capture space");
  await page.goto("/");
  await page.getByRole("button", { name: "Quick capture" }).click();
  const quick = page.getByRole("dialog", { name: "Quick capture" });
  await quick
    .getByRole("textbox", { name: "Thought or link" })
    .fill("Review the reference\nhttps://example.com/reference");
  await quick.getByRole("button", { name: "Create quick note" }).click();
  await expect(noteTitle(page)).toHaveValue("Review the reference");
  await expect(page.locator(".tiptap a")).toHaveAttribute(
    "href",
    "https://example.com/reference",
  );
  await expect(workspacePicker(page).locator("option:checked")).toHaveText(
    "Capture space",
  );
  await choose(page, "Smart Inbox");
  await expect(
    library(page).getByRole("link", {
      name: "Review the reference",
      exact: true,
    }),
  ).toBeVisible();
  await library(page)
    .getByRole("textbox", { name: "Capture a thought, link or idea" })
    .fill("An idea to organize");
  await library(page).getByRole("button", { name: "Save to Inbox" }).click();
  const captured = library(page).getByRole("link", {
    name: "An idea to organize",
    exact: true,
  });
  await expect(captured).toBeVisible();
  await page.reload();
  await captured.click();
  await expand(page, "Organize note");
  await page.getByRole("button", { name: "Mark organized" }).click();
  await expect(
    library(page).getByRole("link", {
      name: "An idea to organize",
      exact: true,
    }),
  ).toHaveCount(0);
  await choose(page, "All notes");
  await expect(
    library(page).getByRole("link", {
      name: "An idea to organize",
      exact: true,
    }),
  ).toBeVisible();
});

test("workspace search reads offline edits, rebuilds results and excludes Trash", async ({
  page,
  context,
}) => {
  await page.goto("/notes");
  await createNote(page, "Field report", "larkspur initial findings");
  await workspace(page, "Personal research");
  const target = await createNote(page, "Trip journal", "larkspur daily entry");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await expect(noteTitle(page)).toHaveValue("Trip journal");
  await body(page).fill("larkspur revised observations");
  await expect(saved(page)).toBeVisible();

  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Command palette" });
  const query = palette.getByRole("combobox", {
    name: "Search notes or actions",
  });
  const results = palette.getByRole("listbox").getByRole("option");
  await expect(
    palette.getByLabel("Search workspace").locator("option:checked"),
  ).toHaveText("Personal research");
  await query.fill("larkspur revised");
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText("Trip journal");
  await expect(results.first()).toContainText("larkspur revised observations");
  await palette.getByRole("button", { name: "Rebuild index" }).click();
  await expect(palette.getByText("Local index rebuilt.")).toBeVisible();
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText("Trip journal");

  await query.fill("larkspur");
  await expect(results).toHaveCount(1);
  await palette
    .getByLabel("Search workspace")
    .selectOption({ label: "Personal workspace" });
  await expect(results).toHaveCount(1);
  await expect(results.first()).toContainText("Field report");
  await palette
    .getByLabel("Search workspace")
    .selectOption({ label: "Personal research" });
  await expect(results.first()).toContainText("Trip journal");
  await query.press("Enter");
  await expect(palette).toBeHidden();
  expect(new URL(page.url()).searchParams.get("note")).toBe(target);

  await page.getByRole("button", { name: "Delete note?", exact: true }).click();
  await page
    .getByRole("button", { name: "Move to Trash", exact: true })
    .click();
  await expect(page.getByText("This note is in Trash.")).toBeVisible();
  await page
    .getByRole("button", { name: "Command palette", exact: true })
    .click();
  await query.fill("larkspur");
  await expect(
    palette.getByText("No matching notes or actions."),
  ).toBeVisible();
});

test("wiki references follow a renamed target and surface a missing target", async ({
  page,
}) => {
  await page.goto("/notes");
  const target = await createNote(page, "Observations", "A target note.");
  const source = await createNote(page, "Lab notebook", "Reference ");
  await body(page).press("End");
  await page.keyboard.type("[[Observations]]");
  await expect(
    body(page).getByRole("link", { name: "Observations" }),
  ).toHaveAttribute("href", "/notes?note=" + target);
  await expect(saved(page)).toBeVisible();

  await page.goto("/notes?note=" + target);
  await noteTitle(page).fill("Renamed observations");
  await expect(saved(page)).toBeVisible();
  await page
    .getByRole("region", { name: "Backlinks" })
    .getByRole("link", { name: "Lab notebook" })
    .click();
  await expect(
    body(page).getByRole("link", { name: "Renamed observations" }),
  ).toBeVisible();

  await page.goto("/notes?note=" + target);
  await page.getByRole("button", { name: "Delete note?", exact: true }).click();
  await page
    .getByRole("button", { name: "Move to Trash", exact: true })
    .click();
  await expect(page.getByText("This note is in Trash.")).toBeVisible();
  await page.goto("/notes?note=" + source);
  await body(page)
    .getByRole("button", { name: "Missing note: Observations" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Resolve note reference" }),
  ).toBeVisible();
});
