import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "./workspace-fixture";

test.use({ timezoneId: "UTC" });

async function tab(page: Page, name: string) {
  await page
    .getByRole("navigation")
    .getByRole("link", { name, exact: true })
    .click();
}

async function save(page: Page) {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toBeHidden();
}

async function addWidget(page: Page, name: string) {
  await page.getByRole("button", { name: "Add widget", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Add widget" })
    .getByRole("button", { name: "Add " + name, exact: true })
    .click();
  return page.getByRole("region", { name, exact: true });
}

test("habit schedules, skips and reminders survive local midnight and offline reload", async ({
  page,
  context,
}) => {
  test.setTimeout(65_000);
  await page.setViewportSize({ width: 320, height: 830 });
  await page.clock.install({ time: new Date("2026-12-13T18:20:00Z") });
  await page.goto("/planning");
  await page.getByRole("button", { name: "New habit", exact: true }).click();
  await page.getByLabel("Habit name").fill("Read fiction");
  await page.getByLabel("Time zone").fill("Asia/Kolkata");
  await page.getByLabel("In-app reminder time").fill("23:00");
  await save(page);
  const habit = page.getByRole("region", { name: "Read fiction" });
  await expect(habit).toContainText("Reminder due");
  await expect(habit.getByText(/Current streak/)).toHaveCount(0);
  await tab(page, "Overview");
  await page.getByRole("button", { name: "Customize dashboard" }).click();
  const widget = await addWidget(page, "Habits");
  await expect(widget).toContainText("Reminder due");
  await widget.getByRole("link", { name: "Read fiction" }).click();
  await habit.getByRole("button", { name: "Complete habit" }).click();
  await expect(habit.getByRole("status")).toHaveText("2026-12-13 · Completed");
  await tab(page, "Overview");
  await expect(widget).toContainText("Completed");
  await widget.getByRole("link", { name: "Read fiction" }).click();
  await habit.getByRole("button", { name: "Edit habit" }).click();
  await page
    .getByRole("combobox", { name: "Schedule", exact: true })
    .selectOption("custom");
  await page.getByLabel("Monday", { exact: true }).check();
  await page
    .getByRole("combobox", { name: "Streak display" })
    .selectOption("show");
  await save(page);
  await expect(habit).toContainText("Schedule changes on 2026-12-14");
  await page.clock.fastForward(11 * 60_000);
  await expect(habit.getByRole("status")).toHaveText("2026-12-14 · Open");
  await habit.getByRole("button", { name: "Skip occurrence" }).click();
  await expect(habit.getByRole("status")).toHaveText("2026-12-14 · Skipped");
  await expect(habit).toContainText("1 completed occurrence");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );

  await tab(page, "Overview");
  await expect(widget).toContainText("Skipped");
  await widget.getByRole("link", { name: "Read fiction" }).click();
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
  await expect(habit.getByRole("status")).toHaveText("2026-12-14 · Skipped");
  await habit.getByLabel("Occurrence date").fill("2026-12-13");
  await expect(habit.getByRole("status")).toHaveText("2026-12-13 · Completed");
  await tab(page, "Activity");
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("habits");
  await expect(page.locator('[data-day="2026-12-13"]')).toHaveAccessibleName(
    /1 completion$/,
  );
  await expect(page.locator('[data-day="2026-12-14"]')).toHaveAccessibleName(
    /0 completions$/,
  );
});

test("project boards share tasks and plan history and ledger survive archive and restore", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: new Date("2026-12-13T12:00:00Z") });
  await page.goto("/");
  const capture = page.getByRole("region", { name: "Quick note capture" });
  await capture.getByRole("textbox").fill("Practice notes");
  await capture.getByRole("button", { name: "Save to Inbox" }).click();
  await expect(
    capture.getByRole("link", { name: "Open saved note" }),
  ).toBeVisible();
  await tab(page, "Planning");
  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await page.getByRole("button", { name: "New project", exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Field guide");
  await save(page);
  const project = page.getByRole("region", { name: "Field guide" });
  await project.getByRole("link", { name: "Open project board" }).click();
  await page.getByRole("button", { name: "New task", exact: true }).click();
  await page.getByLabel("Task title").fill("Review examples");
  await page.getByRole("button", { name: "Save task" }).click();
  await page
    .getByRole("combobox", { name: "Status for Review examples" })
    .selectOption("in-progress");
  await expect(
    page.getByRole("region", { name: "In progress", exact: true }),
  ).toContainText("Review examples");
  await page.getByRole("button", { name: "Eisenhower matrix" }).click();
  await page
    .getByRole("combobox", { name: "Quadrant for Review examples" })
    .selectOption("schedule");
  await expect(
    page.getByRole("region", { name: "Schedule · important, less urgent" }),
  ).toContainText("In progress");
  await page.setViewportSize({ width: 320, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("button", { name: "Kanban", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Status for Review examples" })
    .selectOption("completed");
  await expect(
    page.getByRole("region", { name: "Completed", exact: true }),
  ).toContainText("Review examples");

  await page.getByText("Projects and countdowns", { exact: true }).click();
  await page.getByLabel("Item type").selectOption("countdown");
  await page.getByLabel("Countdown title").fill("Field visit");
  await page.getByLabel("Target date").fill("2026-12-16");
  await page.getByRole("button", { name: "Create countdown" }).click();
  await expect(
    page.getByRole("button", { name: "Field visit", exact: true }),
  ).toBeVisible();

  await page
    .getByRole("link", { name: "Open project plan · Field guide" })
    .click();
  await project.getByRole("button", { name: "Add milestone" }).click();
  await page.getByLabel("Name", { exact: true }).fill("First review");
  await page.getByLabel("Completion rule").selectOption("linked");
  await page.getByRole("checkbox", { name: "Task · Review examples" }).check();
  await page.getByRole("checkbox", { name: "Note · Practice notes" }).check();
  await page.getByRole("checkbox", { name: "Countdown · Field visit" }).check();
  await page.getByRole("button", { name: "Add resource link" }).click();
  await page.getByLabel("Resource title").fill("Field references");
  await page.getByLabel("Resource URL").fill("https://example.org/field");
  await save(page);
  await expect(
    project.getByRole("link", { name: "Field references (external)" }),
  ).toHaveAttribute("href", "https://example.org/field");
  await expect(
    project.getByRole("button", { name: "Complete milestone" }),
  ).toBeDisabled();
  await project.getByRole("link", { name: "Countdown · Field visit" }).click();
  await page
    .getByRole("button", { name: "Mark completed", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Reopen countdown", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await project.getByRole("button", { name: "Complete milestone" }).click();
  await expect(project).toContainText("Measured completion · 1 of 1 complete");

  await page.getByRole("button", { name: "Goals", exact: true }).click();
  await page.getByRole("button", { name: "New goal" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Study progress");
  await page.getByLabel("Completion rule").selectOption("linked");
  await page.getByRole("checkbox", { name: "Task · Review examples" }).check();
  await page.getByLabel("Self-assessed progress (%)").fill("35");
  await save(page);
  const goal = page.getByRole("region", { name: "Study progress" });
  await expect(goal).toContainText("Measured completion · 1 of 1 complete");
  await expect(goal).toContainText("Self-assessed progress · 35%");
  await goal.getByRole("button", { name: "Edit goal" }).click();
  await page.getByLabel("Completion rule").selectOption("manual");
  await save(page);
  await expect(goal).toContainText("Measured completion · 0 of 1 complete");
  await goal.getByText("Previous completion rules and results").click();
  await expect(
    goal.getByText(/All linked tasks and countdowns · 1 of 1 complete/),
  ).toBeVisible();

  await page.getByRole("button", { name: "Learning roadmaps" }).click();
  await page.getByRole("button", { name: "New learning roadmap" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Field study");
  await save(page);
  const roadmap = page.getByRole("region", { name: "Field study" });
  await expect(roadmap).toContainText("Roadmap steps");
  await roadmap.getByRole("button", { name: "Add milestone" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Draft reference notes");
  await page.getByLabel("Milestone order").fill("2");
  await save(page);
  await roadmap.getByRole("button", { name: "Add milestone" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Read source notes");
  await page.getByLabel("Milestone order").fill("1");
  await save(page);
  await expect(roadmap.getByRole("heading", { level: 4 })).toHaveText([
    "Read source notes",
    "Draft reference notes",
  ]);

  await tab(page, "Overview");
  await page.getByRole("button", { name: "Customize dashboard" }).click();
  const widget = await addWidget(page, "Milestones");
  await expect(widget).toContainText("Field guide · Completed");
  await widget.getByRole("link", { name: "First review" }).click();
  const projectUrl = page.url();
  await project.getByRole("button", { name: "Archive project" }).click();
  await expect(project).toContainText("Archived");
  await tab(page, "Overview");
  await expect(widget.getByRole("link", { name: "First review" })).toHaveCount(
    0,
  );
  await tab(page, "Activity");
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("milestones");
  await expect(page.locator('[data-day="2026-12-13"]')).toHaveAccessibleName(
    /1 milestone$/,
  );
  await tab(page, "Planning");
  await page.getByRole("button", { name: "New habit", exact: true }).click();
  await page.getByLabel("Habit name").fill("Weekly reflection");
  await page
    .getByRole("combobox", { name: "Schedule", exact: true })
    .selectOption("weekly");
  await save(page);
  const weekly = page.getByRole("region", { name: "Weekly reflection" });
  await weekly.getByRole("button", { name: "Complete habit" }).click();
  await expect(weekly.getByRole("status")).toHaveText("2026-12-13 · Completed");
  await page.goto("/notes");
  await page
    .getByRole("button", { name: "Workspace backup", exact: true })
    .click();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Back up all workspaces" }).click();
  const backup = await downloading;
  const buffer = await readFile((await backup.path())!);

  const context = await browser.newContext();
  try {
    const restored = await context.newPage();
    await restored.clock.install({ time: new Date("2026-12-13T12:00:00Z") });
    await restored.goto(new URL("/notes", page.url()).href);
    await restored.getByRole("button", { name: "Skip onboarding" }).click();
    await restored
      .getByRole("button", { name: "Workspace backup", exact: true })
      .click();
    await restored.getByLabel("Workspace archive").setInputFiles({
      name: "planning.anice-backup.json",
      mimeType: "application/json",
      buffer,
    });
    await restored
      .getByRole("button", { name: "Restore verified archive" })
      .click();
    await expect(
      restored.getByRole("dialog", { name: "Workspace backup" }),
    ).toBeHidden();
    await tab(restored, "Planning");
    const restoredHabit = restored.getByRole("region", {
      name: "Weekly reflection",
    });
    await restoredHabit.getByLabel("Occurrence date").fill("2026-12-13");
    await expect(restoredHabit.getByRole("status")).toHaveText(
      "2026-12-13 · Completed",
    );
    await restored.goto(projectUrl);
    const restoredProject = restored.getByRole("region", {
      name: "Field guide",
    });
    await expect(restoredProject).toContainText("1 of 1 complete");
    await restoredProject
      .getByRole("button", { name: "Restore project" })
      .click();
    await expect(
      restoredProject.getByRole("button", { name: "Archive project" }),
    ).toBeVisible();
    await restoredProject
      .getByRole("link", { name: "Open project board" })
      .click();
    await restored.getByRole("button", { name: "Eisenhower matrix" }).click();
    await expect(
      restored.getByRole("region", {
        name: "Schedule · important, less urgent",
      }),
    ).toContainText("Review examples");
  } finally {
    await context.close();
  }
});
