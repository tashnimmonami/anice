import { expect, test, type Page } from "./workspace-fixture";

test.use({ timezoneId: "UTC" });

const start = new Date("2026-12-13T00:05:00Z");
const calendar = (page: Page) =>
  page.getByRole("region", { name: "Annual activity" });
const daily = (page: Page) =>
  page.getByRole("region", { name: "Daily activity" });
const timeline = (page: Page) =>
  page.getByRole("region", { name: "Activity timeline" });
const cell = (page: Page, day: string) =>
  calendar(page).locator('[data-day="' + day + '"]');

test("one completed focus session contributes exactly once across tabs and corrections", async ({
  page,
  context,
}) => {
  test.setTimeout(65_000);
  await page.clock.install({ time: start });
  await page.goto("/timing");
  await page.getByText("Pomodoro settings", { exact: true }).click();
  await page.getByLabel("Focus minutes", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Save Pomodoro settings" }).click();
  await expect(
    page.getByRole("timer", { name: "Pomodoro time remaining" }),
  ).toHaveText("01:00");
  await page.getByLabel("Session goal").fill("Private draft");
  await page.getByRole("button", { name: "Start focus", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  const observer = await context.newPage();
  try {
    await observer.clock.install({
      time: new Date(await page.evaluate(() => Date.now())),
    });
    await observer.goto("/activity");
    await observer
      .getByRole("combobox", { name: "Activity filter" })
      .selectOption("focus");
    await Promise.all([
      page.clock.fastForward(70_000),
      observer.clock.fastForward(70_000),
    ]);
    await expect(cell(observer, "2026-12-13")).toHaveAccessibleName(
      /1 session$/,
    );
    await expect(timeline(observer).getByRole("listitem")).toHaveCount(1);
    await expect(timeline(observer)).toContainText("1 min of focus");
    await expect(timeline(observer)).not.toContainText("Private draft");
  } finally {
    await observer.close();
  }
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Activity", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("focus");
  await expect(daily(page).getByRole("status")).toHaveText("1 session");
  await page.getByText("Activity time zone · UTC", { exact: true }).click();
  await page
    .getByLabel("Time zone for new activity")
    .fill("America/Los_Angeles");
  await page.getByRole("button", { name: "Save time zone" }).click();
  await expect(
    page.getByText("Activity time zone · America/Los_Angeles"),
  ).toBeVisible();
  await expect(cell(page, "2026-12-13")).toHaveAccessibleName(/1 session$/);
  await expect(cell(page, "2026-12-12")).toHaveAccessibleName(/0 sessions$/);
  await timeline(page)
    .getByRole("button", { name: "Correct focus activity" })
    .click();
  const correction = page.getByRole("dialog", {
    name: "Correct focus activity",
  });
  await correction
    .getByLabel("Activity date and time")
    .fill("2026-12-14T12:00");
  await correction.getByLabel("Minutes").fill("2");
  await correction.getByRole("button", { name: "Save correction" }).click();
  await expect(cell(page, "2026-12-13")).toHaveAccessibleName(/0 sessions$/);
  await expect(cell(page, "2026-12-14")).toHaveAccessibleName(/1 session$/);
  await expect(timeline(page)).toContainText("2 min of focus");
  await timeline(page)
    .getByRole("button", { name: "Correct focus activity" })
    .click();
  await correction.getByLabel("Exclude this session from reports").check();
  await correction.getByRole("button", { name: "Save correction" }).click();
  await expect(timeline(page)).toContainText("Excluded");
  await page.reload();
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("focus");
  await expect(cell(page, "2026-12-14")).toHaveAccessibleName(/0 sessions$/);
  await expect(timeline(page).getByRole("listitem")).toHaveCount(1);
});

test("activity uses real saved work and provides an accessible calendar, reports and manual entries", async ({
  page,
}) => {
  test.setTimeout(65_000);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.clock.setFixedTime(start);
  await page.goto("/notes");
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await expect(page).toHaveURL(/note=/);
  const noteUrl = page.url();
  await page
    .getByRole("textbox", { name: "Note title", exact: true })
    .fill("Private heading");
  await page.goto("/activity");
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("notes");
  await expect(cell(page, "2026-12-13")).toHaveAccessibleName(/0 notes$/);
  await page.goBack();
  const body = page.getByRole("textbox", { name: "Note body", exact: true });
  await body.fill("Write the first draft");
  await expect(
    page.getByText("Saved on device", { exact: true }),
  ).toBeVisible();
  await body.fill("Write the revised draft");
  await expect(
    page.getByText("Saved on device", { exact: true }),
  ).toBeVisible();
  await page.goto("/activity");
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("notes");
  await expect(cell(page, "2026-12-13")).toHaveAccessibleName(/1 note$/);
  await expect(timeline(page)).not.toContainText("Private heading");

  await page.goto(noteUrl);
  await page.getByRole("button", { name: "Delete note" }).click();
  await page.getByRole("button", { name: "Move to Trash" }).click();
  await expect(page.getByText("This note is in Trash.")).toBeVisible();
  await page.goto("/activity");
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("notes");
  await expect(cell(page, "2026-12-13")).toHaveAccessibleName(/0 notes$/);
  await page.goto(noteUrl);
  await page.getByRole("button", { name: "Restore note", exact: true }).click();
  await expect(body).toBeEditable();
  await page.goto("/activity");
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("notes");
  await expect(cell(page, "2026-12-13")).toHaveAccessibleName(/1 note$/);

  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Tasks", exact: true })
    .click();
  await page.getByRole("button", { name: "New task", exact: true }).click();
  const taskEditor = page.getByRole("dialog", { name: "New task" });
  await taskEditor.getByLabel("Task title").fill("Private task");
  await taskEditor
    .getByRole("button", { name: "Save task", exact: true })
    .click();
  const task = page
    .getByRole("region", { name: "Task list" })
    .getByRole("listitem")
    .filter({ hasText: "Private task" });
  await task.getByRole("button", { name: "Complete", exact: true }).click();
  await expect(
    task.getByRole("button", { name: "Reopen", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Activity", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("tasks");
  await expect(cell(page, "2026-12-13")).toHaveAccessibleName(/1 task$/);
  await expect(timeline(page)).not.toContainText("Private task");
  await page.goBack();
  await task.getByRole("button", { name: "Reopen", exact: true }).click();
  await expect(
    task.getByRole("button", { name: "Complete", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Activity", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("tasks");
  await expect(cell(page, "2026-12-13")).toHaveAccessibleName(/0 tasks$/);
  await page.goBack();
  await task.getByRole("button", { name: "Complete", exact: true }).click();
  await expect(
    task.getByRole("button", { name: "Reopen", exact: true }),
  ).toBeVisible();
  await task.getByRole("button", { name: "Edit task", exact: true }).click();
  await page.getByRole("button", { name: "Delete task", exact: true }).click();
  await page
    .getByRole("button", { name: "Confirm delete task", exact: true })
    .click();
  await expect(task).toHaveCount(0);
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Activity", exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("tasks");
  await expect(cell(page, "2026-12-13")).toHaveAccessibleName(/0 tasks$/);

  await page.getByRole("button", { name: "Log activity", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Log activity" });
  await form.getByLabel("Label (optional)").fill("Practical revision");
  await form.getByLabel("Minutes").fill("35");
  await form.getByRole("button", { name: "Save activity" }).click();
  await page
    .getByRole("combobox", { name: "Activity filter" })
    .selectOption("study");
  await expect(cell(page, "2026-12-13")).toHaveAccessibleName(/35 min$/);
  await expect(daily(page)).toContainText("Practical revision");
  await page.getByText("Calendar list view", { exact: true }).click();
  await expect(
    calendar(page).getByRole("button", { name: /Dec 13, 2026 · 35 min/ }),
  ).toBeVisible();
  await cell(page, "2026-12-13").press("ArrowRight");
  await expect(cell(page, "2026-12-14")).toBeFocused();
  await expect(
    daily(page).getByText("No activity for this filter on this day."),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Report period" })
    .selectOption("weekly");
  await expect(
    page.getByRole("table", { name: /Weekly activity/ }),
  ).toContainText("35 min");
  await page.getByRole("checkbox", { name: "Show streaks" }).check();
  await expect(page.getByText("Longest streak in 2026")).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Annual recap" }),
  ).toContainText("35 min");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await timeline(page).getByRole("button", { name: "Edit activity" }).click();
  const edit = page.getByRole("dialog", { name: "Edit activity" });
  await edit
    .getByRole("button", { name: "Delete activity", exact: true })
    .click();
  await edit.getByRole("button", { name: "Confirm delete activity" }).click();
  await expect(timeline(page).getByRole("listitem")).toHaveCount(0);
});
