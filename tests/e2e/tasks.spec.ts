import { expect, test, type Page } from "./workspace-fixture";

const editor = (page: Page) =>
  page
    .getByRole("dialog")
    .filter({ has: page.getByLabel("Task title", { exact: true }) });
const list = (page: Page) =>
  page.getByRole("region", { name: "Task list", exact: true });
const row = (page: Page, title: string) =>
  list(page)
    .getByRole("listitem")
    .filter({ has: page.getByText(title, { exact: true }) });
const nav = (page: Page) =>
  page.getByRole("navigation", { name: "Task views" });

async function addTask(page: Page, title: string, fill?: () => Promise<void>) {
  await page.getByRole("button", { name: "New task", exact: true }).click();
  await editor(page).getByLabel("Task title", { exact: true }).fill(title);
  await fill?.();
  await editor(page)
    .getByRole("button", { name: "Save task", exact: true })
    .click();
  await expect(editor(page)).toBeHidden();
}
async function switchView(page: Page, label: string) {
  await nav(page).getByRole("button", { name: label, exact: true }).click();
}

test("task views share persisted tasks, subtasks, statuses, priorities and workspace links", async ({
  page,
}) => {
  test.setTimeout(65000);
  await page.clock.setFixedTime(new Date("2026-12-12T12:00:00Z"));
  await page.goto("/notes");
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Note title", exact: true })
    .fill("Reference file");
  await expect(
    page.getByText("Saved on device", { exact: true }),
  ).toBeVisible();
  await page.getByText("Manage collections", { exact: true }).click();
  await page.getByRole("button", { name: "New folder", exact: true }).click();
  const folder = page.getByRole("dialog", { name: "New folder" });
  await folder.getByRole("textbox", { name: /name/i }).fill("Reports");
  await folder
    .getByRole("button", { name: "Create folder", exact: true })
    .click();
  await expect(folder).toBeHidden();
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await page.getByText("Projects and countdowns", { exact: true }).click();
  await page.getByLabel("Item name", { exact: true }).fill("Field project");
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Field project", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "Item type", exact: true })
    .selectOption("countdown");
  await page.getByLabel("Countdown title").fill("Launch timer");
  await page.getByLabel("Target date").fill("2026-12-15");
  await page.getByLabel("Exact time (optional)").fill("12:00");
  await page
    .getByRole("button", { name: "Create countdown", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Launch timer", exact: true }),
  ).toBeVisible();

  await addTask(page, "Field review", async () => {
    const form = editor(page);
    await form
      .getByRole("combobox", { name: "Priority", exact: true })
      .selectOption("high");
    await form
      .getByRole("combobox", { name: "Status", exact: true })
      .selectOption("in-progress");
    await form.getByLabel("Due timing").selectOption("date");
    await form.getByLabel("Due date", { exact: true }).fill("2026-12-12");
    await form.getByLabel("Deadline date").fill("2026-12-14");
    await form.getByText("Link workspace items").click();
    for (const label of [
      "Note · Reference file",
      "Folder · Reports",
      "Project · Field project",
      "Countdown · Launch timer",
    ]) {
      await form.getByRole("checkbox", { name: label, exact: true }).check();
    }
  });
  const main = row(page, "Field review");
  await expect(main).toContainText("In progress · High priority");
  await expect(main.getByRole("link")).toHaveCount(4);
  const id = await main.getAttribute("data-task-id");
  await main.getByRole("button", { name: "Add subtask", exact: true }).click();
  await editor(page).getByLabel("Task title").fill("Gather figures");
  await editor(page)
    .getByRole("button", { name: "Save task", exact: true })
    .click();
  await expect(row(page, "Gather figures")).toContainText(
    "Subtask of Field review",
  );
  await switchView(page, "Today");
  await expect(row(page, "Field review")).toHaveAttribute("data-task-id", id!);
  await expect(row(page, "Gather figures")).toHaveCount(0);

  await page
    .getByRole("button", { name: "New saved task view", exact: true })
    .click();
  const custom = page.getByRole("dialog", { name: "New saved task view" });
  await custom.getByLabel("View name").fill("Priority review");
  await custom.getByLabel("Priority filter").selectOption("high");
  await custom
    .getByLabel("Project filter")
    .selectOption({ label: "Field project" });
  await custom.getByRole("button", { name: "Save view", exact: true }).click();
  await expect(
    list(page).getByRole("heading", { name: "Priority review" }),
  ).toBeVisible();
  await expect(row(page, "Field review")).toHaveAttribute("data-task-id", id!);
  await page.reload();
  await expect(row(page, "Field review")).toHaveAttribute("data-task-id", id!);
  await expect(
    row(page, "Field review").getByRole("link", {
      name: "Countdown · Launch timer",
    }),
  ).toBeVisible();
  await row(page, "Field review")
    .getByRole("link", { name: "Project · Field project" })
    .click();
  await expect(
    list(page).getByRole("heading", { name: "Field project" }),
  ).toBeVisible();

  await switchView(page, "All tasks");
  await addTask(page, "Late work", async () =>
    editor(page).getByLabel("Deadline date").fill("2026-12-11"),
  );
  await addTask(page, "Future work", async () =>
    editor(page).getByLabel("Deadline date").fill("2026-12-16"),
  );
  await switchView(page, "Overdue");
  await expect(row(page, "Late work")).toBeVisible();
  await expect(row(page, "Future work")).toHaveCount(0);
  await switchView(page, "Upcoming");
  await expect(row(page, "Future work")).toBeVisible();
  await expect(row(page, "Late work")).toHaveCount(0);
  await switchView(page, "Today");
  await main.getByRole("button", { name: "Complete", exact: true }).click();
  await expect(main).toHaveCount(0);
  await switchView(page, "Completed");
  await expect(main).toHaveAttribute("data-task-id", id!);
  await main.getByRole("button", { name: "Reopen", exact: true }).click();
  await expect(main).toHaveCount(0);
  await switchView(page, "All tasks");
  await main.getByRole("button", { name: "Edit task" }).click();
  await editor(page).getByLabel("Task title").fill("Field review revised");
  await editor(page)
    .getByRole("button", { name: "Save task", exact: true })
    .click();
  const revised = row(page, "Field review revised");
  await expect(revised).toHaveAttribute("data-task-id", id!);
  await revised.getByRole("button", { name: "Edit task" }).click();
  await editor(page)
    .getByRole("button", { name: "Delete task", exact: true })
    .click();
  await editor(page)
    .getByRole("button", { name: "Confirm delete task", exact: true })
    .click();
  await expect(revised).toHaveCount(0);
  await expect(row(page, "Gather figures")).toHaveCount(0);
});

test("recurring completion advances the same record and stores distinct completion events", async ({
  page,
  context,
}) => {
  await page.goto("/tasks");
  await addTask(page, "Month-end review", async () => {
    const form = editor(page);
    await form.getByLabel("Due timing").selectOption("date");
    await form.getByLabel("Due date", { exact: true }).fill("2026-01-31");
    await form.getByLabel("Repeat unit").selectOption("month");
  });
  const recurring = row(page, "Month-end review");
  const id = await recurring.getAttribute("data-task-id");
  const other = await context.newPage();
  await other.goto("/tasks");
  await expect(row(other, "Month-end review")).toContainText("2026-01-31");
  for (const view of [page, other]) {
    await row(view, "Month-end review")
      .getByRole("button", { name: "Edit task", exact: true })
      .click();
    await editor(view)
      .getByRole("combobox", { name: "Status", exact: true })
      .selectOption("completed");
  }
  await editor(page)
    .getByRole("button", { name: "Save task", exact: true })
    .click();
  await expect(editor(page)).toBeHidden();
  await editor(other)
    .getByRole("button", { name: "Save task", exact: true })
    .click();
  await expect(editor(other).getByRole("alert")).toContainText(
    "changed in another view",
  );
  await editor(other)
    .getByRole("button", { name: "Close", exact: true })
    .click();
  await expect(recurring).toContainText("Due 2026-02-28");
  await expect(recurring).toHaveAttribute("data-task-id", id!);
  await switchView(page, "Completed");
  await expect(list(page).getByText(/Occurrence 1 completed/)).toBeVisible();
  await expect(list(page).getByText(/Occurrence 2 completed/)).toHaveCount(0);
  await switchView(page, "All tasks");
  await recurring
    .getByRole("button", { name: "Complete", exact: true })
    .click();
  await expect(recurring).toContainText("Due 2026-03-31");
  await page.reload();
  await expect(recurring).toHaveAttribute("data-task-id", id!);
  await switchView(page, "Completed");
  await expect(list(page).getByText(/Occurrence \d completed/)).toHaveCount(2);
});

test("daily, weekly and monthly calendar separate civil deadlines from timed events when the zone changes", async ({
  page,
  context,
}) => {
  const browser = await context.newCDPSession(page);
  await browser.send("Emulation.setTimezoneOverride", {
    timezoneId: "America/New_York",
  });
  await page.clock.setFixedTime(new Date("2026-03-08T04:30:00Z"));
  await page.goto("/tasks");
  await addTask(page, "Late meeting", async () => {
    await editor(page).getByLabel("Due timing").selectOption("time");
    await editor(page).getByLabel("Due date and time").fill("2026-03-07T23:45");
  });
  await addTask(page, "Floating deadline", async () =>
    editor(page).getByLabel("Deadline date").fill("2026-03-07"),
  );
  await switchView(page, "Calendar");
  const calendar = page.getByRole("region", {
    name: "Task calendar",
    exact: true,
  });
  const march7 = calendar.getByRole("region", {
    name: "2026-03-07",
    exact: true,
  });
  const march8 = calendar.getByRole("region", {
    name: "2026-03-08",
    exact: true,
  });
  await expect(
    march7.getByRole("button", { name: /Late meeting/ }),
  ).toBeVisible();
  await expect(
    march7.getByRole("button", { name: "Deadline Floating deadline" }),
  ).toBeVisible();
  await calendar.getByLabel("Calendar layout").selectOption("week");
  await expect(
    march7.getByRole("button", { name: /Late meeting/ }),
  ).toBeVisible();
  await calendar.getByLabel("Calendar layout").selectOption("day");
  await expect(
    march7.getByRole("button", { name: /Late meeting/ }),
  ).toBeVisible();
  await browser.send("Emulation.setTimezoneOverride", { timezoneId: "UTC" });
  await page.reload();
  await calendar.getByLabel("Calendar layout").selectOption("month");
  await expect(
    march7.getByRole("button", { name: "Deadline Floating deadline" }),
  ).toBeVisible();
  await expect(
    march7.getByRole("button", { name: /Late meeting/ }),
  ).toHaveCount(0);
  await expect(
    march8.getByRole("button", { name: /Late meeting/ }),
  ).toBeVisible();
});

test("in-app reminders require explicit opt-in before requesting browser permission", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(Notification, "permission", {
      configurable: true,
      get: () =>
        localStorage.getItem("fixture-task-permission") === "asked"
          ? "granted"
          : "default",
    });
    Notification.requestPermission = async () => {
      localStorage.setItem("fixture-task-permission", "asked");
      return "granted";
    };
    ServiceWorkerRegistration.prototype.showNotification = async (message) => {
      const counts = Number(
        localStorage.getItem("fixture-task-notifications") ?? 0,
      );
      localStorage.setItem("fixture-task-notifications", String(counts + 1));
      localStorage.setItem("fixture-task-notification-message", message);
    };
  });
  await page.clock.setFixedTime(new Date("2026-12-12T12:00:00Z"));
  await page.goto("/tasks");
  await addTask(page, "Private reminder content", async () => {
    const form = editor(page);
    await form.getByLabel("Reminder date and time").fill("2026-12-11T10:00");
    await form.getByLabel("Time zone", { exact: true }).fill("UTC");
  });
  await expect(
    page.getByText("One task reminder is due.", { exact: false }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("fixture-task-permission")),
  ).toBeNull();
  await switchView(page, "Reminders");
  await expect(row(page, "Private reminder content")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          (await navigator.serviceWorker.getRegistration())?.active?.state,
      ),
    )
    .toBe("activated");
  await page
    .getByRole("button", { name: "Enable browser notifications", exact: true })
    .click();
  await expect(
    page.getByText("Browser notifications enabled.", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem("fixture-task-notifications")),
    )
    .toBe("1");
  expect(
    await page.evaluate(() =>
      localStorage.getItem("fixture-task-notification-message"),
    ),
  ).toBe("Task reminder");
  await page.reload();
  await expect(row(page, "Private reminder content")).toBeVisible();
  await row(page, "Private reminder content")
    .getByRole("button", { name: "Complete", exact: true })
    .click();
  await expect(
    page.getByText("One task reminder is due.", { exact: false }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("fixture-task-notifications"),
    ),
  ).toBe("1");
});
