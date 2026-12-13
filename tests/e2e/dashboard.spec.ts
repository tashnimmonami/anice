import { expect, test, type Page } from "./workspace-fixture";

test.use({ timezoneId: "UTC" });

const widget = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });
const cards = (page: Page) => page.locator("[data-widget]");
const customize = (page: Page) =>
  page.getByRole("button", { name: "Customize dashboard", exact: true });
const dashboard = (page: Page) =>
  page
    .getByRole("navigation")
    .getByRole("link", { name: "Overview", exact: true });

async function addWidget(page: Page, name: string) {
  await page.getByRole("button", { name: "Add widget", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Add widget" })
    .getByRole("button", { name: "Add " + name, exact: true })
    .click();
  await expect(widget(page, name)).toBeVisible();
}

async function addTask(
  page: Page,
  title: string,
  due: { date: string; timed?: boolean },
) {
  await page.getByRole("button", { name: "New task", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "New task" });
  await editor.getByLabel("Task title").fill(title);
  await editor
    .getByRole("combobox", { name: "Due timing" })
    .selectOption(due.timed ? "time" : "date");
  await editor
    .getByLabel(due.timed ? "Due date and time" : "Due date", { exact: true })
    .fill(due.date);
  await editor.getByRole("button", { name: "Save task", exact: true }).click();
  await expect(editor).toBeHidden();
}

test("home widgets can be rearranged by pointer and keyboard and retain their layout offline", async ({
  page,
  context,
}) => {
  test.setTimeout(65_000);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await expect(cards(page)).toHaveCount(3);
  const capture = widget(page, "Quick note capture");
  const tasks = widget(page, "Today’s tasks");
  const countdown = widget(page, "Countdowns");
  await expect(tasks.getByText("No tasks due today.")).toBeVisible();
  await expect(countdown.getByText("No active countdowns.")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          (await navigator.serviceWorker.getRegistration())?.active?.state,
      ),
    )
    .toBe("activated");

  await context.setOffline(true);
  await capture.getByRole("textbox").fill("Offline dashboard capture");
  await capture.getByRole("button", { name: "Save to Inbox" }).click();
  const opened = capture.getByRole("link", { name: "Open saved note" });
  await expect(opened).toBeVisible();
  const noteHref = (await opened.getAttribute("href"))!;

  await customize(page).press("Enter");
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "anice.dashboard") {
        Storage.prototype.setItem = setItem;
        throw new DOMException("Simulated storage limit", "QuotaExceededError");
      }
      setItem.call(this, key, value);
    };
  });
  await page.getByRole("button", { name: "Add widget", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Add widget" });
  await picker.getByRole("button", { name: "Add Pinned notes" }).click();
  await expect(picker.getByRole("alert")).toContainText("could not be saved");
  await expect(cards(page)).toHaveCount(3);
  await picker.getByRole("button", { name: "Add Pinned notes" }).click();
  await expect(picker).toBeHidden();
  const pinned = widget(page, "Pinned notes");
  await expect(pinned.getByText(/Pin a note/)).toBeVisible();
  await pinned.locator("summary").press("Enter");
  await pinned.getByRole("button", { name: "Move earlier" }).press("Enter");
  await expect(cards(page).nth(2)).toHaveAttribute("data-widget", "pinned");
  await expect(pinned.locator("summary")).toBeFocused();
  await pinned.locator("summary").press("Enter");
  await pinned
    .getByRole("combobox", { name: "Widget size" })
    .selectOption("large");
  await expect(pinned).toHaveAttribute("data-size", "large");
  await pinned.locator("summary").press("Enter");

  const grip = countdown.locator(".dashboard-drag-handle");
  await grip.scrollIntoViewIfNeeded();
  const start = (await grip.boundingBox())!;
  const end = (await capture.getByRole("heading").boundingBox())!;
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, {
    steps: 12,
  });
  await page.mouse.up();
  await expect(cards(page).first()).toHaveAttribute(
    "data-widget",
    "countdowns",
  );
  const handle = countdown.locator(".dashboard-resize-handle");
  await handle.scrollIntoViewIfNeeded();
  const bounds = (await handle.boundingBox())!;
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 52, { steps: 5 });
  await page.mouse.up();
  await expect(countdown).toHaveAttribute("data-size", "medium");

  await capture.locator("summary").press("Enter");
  await capture.getByRole("button", { name: "Remove widget" }).press("Enter");
  await expect(capture).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Add widget", exact: true }),
  ).toBeFocused();
  await page.setViewportSize({ width: 320, height: 800 });
  await page.reload();
  await expect(cards(page)).toHaveCount(3);
  await expect(cards(page).first()).toHaveAttribute(
    "data-widget",
    "countdowns",
  );
  await expect(countdown).toHaveAttribute("data-size", "medium");
  await expect(pinned).toHaveAttribute("data-size", "large");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await page.goto(noteHref);
  await expect(
    page.getByRole("textbox", { name: "Note title", exact: true }),
  ).toHaveValue("Offline dashboard capture");
});

test("dashboard reads real notes, tasks, events, study plans and timing state", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.clock.install({ time: new Date("2026-12-12T12:00:00Z") });
  await page.goto("/");
  const capture = widget(page, "Quick note capture");
  await capture.getByRole("textbox").fill("Physics revision notes");
  await capture.getByRole("button", { name: "Save to Inbox" }).click();
  await capture.getByRole("link", { name: "Open saved note" }).click();
  await page.getByText("Organize note", { exact: true }).click();
  await page.getByRole("button", { name: "Pin note", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pin note", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const noteUrl = page.url();

  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Tasks", exact: true })
    .click();
  await addTask(page, "Practice questions", { date: "2026-12-12" });
  await addTask(page, "Practice interview", {
    date: "2026-12-14T12:00",
    timed: true,
  });
  await page.getByText("Projects and countdowns", { exact: true }).click();
  await page
    .getByRole("combobox", { name: "Item type" })
    .selectOption("countdown");
  await page.getByLabel("Countdown title").fill("Physics final");
  await page.getByRole("combobox", { name: "Event type" }).selectOption("exam");
  await page.getByLabel("Subject", { exact: true }).fill("Physics");
  await page.getByLabel("Target date").fill("2026-12-15");
  await page.getByLabel("Event time zone").fill("UTC");
  await page
    .getByRole("combobox", { name: "Revision plan" })
    .selectOption({ label: "Note · Physics revision notes" });
  await page.getByRole("button", { name: "Create countdown" }).click();
  await expect(
    page.getByRole("button", { name: "Physics final" }),
  ).toBeVisible();

  await dashboard(page).click();
  const today = widget(page, "Today’s tasks");
  await expect(
    today.getByRole("link", { name: "Practice questions" }),
  ).toBeVisible();
  await today
    .getByRole("button", { name: "Complete Practice questions" })
    .click();
  await expect(today.getByText("No tasks due today.")).toBeVisible();
  const count = widget(page, "Countdowns");
  await expect(
    count.getByRole("link", { name: "Physics final" }),
  ).toBeVisible();
  await expect(count.getByText("3 days remaining")).toBeVisible();

  await customize(page).click();
  for (const name of [
    "Pinned notes",
    "Upcoming events",
    "Study summaries",
    "Pomodoro",
    "Stopwatch",
    "Digital and world clocks",
  ]) {
    await addWidget(page, name);
  }
  await expect(cards(page)).toHaveCount(9);
  await expect(
    widget(page, "Pinned notes").getByRole("link", {
      name: "Physics revision notes",
    }),
  ).toBeVisible();
  await expect(
    widget(page, "Upcoming events").getByRole("link", {
      name: "Practice interview",
    }),
  ).toBeVisible();
  const study = widget(page, "Study summaries");
  await expect(study.getByText("Physics · 3 days remaining")).toBeVisible();
  await expect(
    study.getByRole("link", { name: "Open revision plan" }),
  ).toHaveAttribute(
    "href",
    new URL(noteUrl).pathname + new URL(noteUrl).search,
  );
  const clocks = widget(page, "Digital and world clocks");
  await clocks.getByLabel("Named time zone").fill("Pacific/Auckland");
  await clocks.getByRole("button", { name: "Add world clock" }).click();
  await expect(
    clocks.getByText("Pacific/Auckland", { exact: true }),
  ).toBeVisible();

  const pomodoro = widget(page, "Pomodoro");
  await pomodoro.getByLabel("Session goal").fill("Read the revision plan");
  await pomodoro
    .getByRole("button", { name: "Start focus", exact: true })
    .click();
  await expect(
    pomodoro.getByText(/Running · Read the revision plan/),
  ).toBeVisible();
  await expect(
    widget(page, "Stopwatch").getByRole("button", { name: "Start stopwatch" }),
  ).toBeDisabled();
  await pomodoro.locator("summary").click();
  await pomodoro.getByRole("button", { name: "Remove widget" }).click();
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Timing", exact: true })
    .click();
  await expect(
    page.getByText(/Running · Read the revision plan/),
  ).toBeVisible();
  await expect(
    page.getByText("Pacific/Auckland", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Reset", exact: true }).click();

  await dashboard(page).click();
  const watch = widget(page, "Stopwatch");
  await watch.getByRole("button", { name: "Start stopwatch" }).click();
  await page.clock.fastForward(7_000);
  await watch.getByRole("button", { name: "Pause", exact: true }).click();
  const elapsed = await watch
    .getByRole("timer", { name: "Stopwatch elapsed time" })
    .innerText();
  expect(elapsed).toMatch(/^00:0[7-9]$/);
  await page.reload();
  await expect(
    watch.getByRole("timer", { name: "Stopwatch elapsed time" }),
  ).toHaveText(elapsed);
  await watch.getByRole("button", { name: "Stop stopwatch" }).click();
  await expect(
    watch.getByRole("button", { name: "Start stopwatch" }),
  ).toBeVisible();
});
