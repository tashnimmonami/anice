import { expect, test, type Page } from "./workspace-fixture";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const remaining = (page: Page) =>
  page.getByRole("timer", { name: "Pomodoro time remaining" });
const stopwatch = (page: Page) =>
  page.getByRole("timer", { name: "Stopwatch elapsed time" });
const clockStart = new Date("2026-12-12T12:00:00Z");

async function shortSessions(page: Page) {
  await page.getByText("Pomodoro settings", { exact: true }).click();
  for (const label of [
    "Focus minutes",
    "Short break minutes",
    "Long break minutes",
  ])
    await page.getByLabel(label, { exact: true }).fill("1");
  await page.getByLabel("Focus sessions before a long break").fill("2");
  await button(page, "Save Pomodoro settings").click();
  await expect(remaining(page)).toHaveText("01:00");
}

test("Pomodoro recovers on reload and sleep, shares Focus Room and completes once across tabs", async ({
  page,
  context,
}) => {
  await page.clock.install({ time: clockStart });
  await page.goto("/timing");
  await shortSessions(page);
  await page.getByLabel("Session goal").fill("Review the draft");
  await button(page, "Start focus").click();
  await expect(button(page, "Pause")).toBeVisible();
  await expect(button(page, "Start stopwatch")).toBeDisabled();
  await page.clock.fastForward(8_000);
  await button(page, "Pause").click();
  await expect(button(page, "Resume")).toBeVisible();
  const paused = await remaining(page).innerText();
  expect(paused).toMatch(/^00:5[01-2]$/);
  await page.clock.fastForward(75_000);
  await page.reload();
  await expect(remaining(page)).toHaveText(paused);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByLabel("Workspace style").selectOption("expressive-dark");
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "dark");
  await page.keyboard.press("Escape");
  await expect(remaining(page)).toHaveText(paused);
  await page.getByRole("link", { name: "Open Focus Room" }).click();
  await expect(
    page.getByRole("heading", { name: "Focus Room", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Workspace" }),
  ).toBeHidden();
  await expect(page.getByText(/Paused · Review the draft/)).toBeVisible();
  await page
    .getByRole("combobox", { name: "Ambient sound" })
    .selectOption("rain");
  await page
    .getByRole("combobox", { name: "Ambient sound" })
    .selectOption("off");
  if (await button(page, "Enter fullscreen").isVisible()) {
    await button(page, "Enter fullscreen").click();
    await expect(button(page, "Exit fullscreen")).toBeVisible();
    await button(page, "Exit fullscreen").click();
  }
  await button(page, "Resume").click();
  await expect(page.getByText(/Running · Review the draft/)).toBeVisible();
  await page.reload();
  await expect(button(page, "Pause")).toBeVisible();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const second = await context.newPage();
  try {
    await second.clock.install({
      time: new Date(await page.evaluate(() => Date.now())),
    });
    await second.goto("/timing");
    await expect(button(second, "Pause")).toBeVisible();
    await Promise.all([
      page.clock.fastForward(75_000),
      second.clock.fastForward(75_000),
    ]);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: false,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect(page.getByText("Focus session completed.")).toBeVisible();
    await page.getByRole("link", { name: "Exit Focus Room" }).click();
    await expect(
      page.getByText("Completed · 01:00", { exact: true }),
    ).toHaveCount(1);
    await expect(
      second.getByText("Completed · 01:00", { exact: true }),
    ).toHaveCount(1);
    await expect(button(second, "Start short break")).toBeVisible();
    await button(second, "Start short break").click();
    await second.clock.fastForward(70_000);
    await expect(
      second.getByText("Completed · 01:00", { exact: true }),
    ).toHaveCount(2);
    await expect(button(second, "Start focus")).toBeVisible();
  } finally {
    await second.close();
  }
});

test("stopwatch ignores wall-clock changes and distinguishes a finished run from a reset", async ({
  page,
}) => {
  await page.clock.install({ time: clockStart });
  await page.goto("/timing");
  await button(page, "Start stopwatch").click();
  await expect(button(page, "Stop stopwatch")).toBeVisible();
  await page.clock.setFixedTime(new Date("2026-12-12T19:00:00Z"));
  await page.clock.fastForward(6_000);
  await expect(stopwatch(page)).toHaveText(/^00:0[6-8]$/);
  await button(page, "Pause").click();
  const paused = await stopwatch(page).innerText();
  await page.clock.setFixedTime(new Date("2026-12-12T06:00:00Z"));
  await page.clock.fastForward(25_000);
  await expect(stopwatch(page)).toHaveText(paused);
  await button(page, "Resume").click();
  await page.clock.fastForward(5_000);
  await button(page, "Stop stopwatch").click();
  await expect(page.getByText(/^Completed · 00:1[1-5]$/)).toBeVisible();
  await button(page, "Start stopwatch").click();
  await button(page, "Reset").click();
  await expect(page.getByText(/^Cancelled · 00:0/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^Cancelled · 00:0/)).toBeVisible();
  await expect(stopwatch(page)).toHaveText("00:00");
});

test("clocks show locale-aware dates in the named zones and persist zone choices", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-12T16:30:00Z"));
  await page.goto("/timing");
  const field = page.getByLabel("Named time zone");
  await field.fill("+05:30");
  await button(page, "Add world clock").click();
  await expect(page.getByRole("alert")).toContainText(
    "Enter a named time zone",
  );
  await field.fill("Pacific/Auckland");
  await button(page, "Add world clock").click();
  const zone = page
    .locator(".timing-world-clock")
    .filter({ hasText: "Pacific/Auckland" });
  const formatted = await page.evaluate(() =>
    new Intl.DateTimeFormat(undefined, {
      timeZone: "Pacific/Auckland",
      timeStyle: "medium",
      dateStyle: "long",
    }).format(new Date()),
  );
  await expect(zone.locator("time")).toHaveText(formatted);
  await expect(
    page.getByRole("heading", { name: "Local clock" }),
  ).toBeVisible();
  await page.reload();
  await expect(zone.locator("time")).toHaveText(formatted);
  await page.getByText("Remove world clocks", { exact: true }).click();
  await button(page, "Remove Pacific/Auckland").click();
  await expect(zone).toHaveCount(0);
});

test("closing the timer tab records a due session when the offline app reopens", async ({
  page,
  context,
}) => {
  await page.clock.install({ time: clockStart });
  await page.goto("/timing");
  await shortSessions(page);
  await expect
    .poll(() =>
      page.evaluate(
        async () => (await navigator.serviceWorker.ready).active?.state,
      ),
    )
    .toBe("activated");
  await button(page, "Start focus").click();
  await expect(button(page, "Pause")).toBeVisible();
  const target = page.url();
  await page.close();
  await context.setOffline(true);
  const reopened = await context.newPage();
  await reopened.clock.install({
    time: new Date(clockStart.getTime() + 120_000),
  });
  await reopened.goto(target);
  await expect(
    reopened.getByText("Completed · 01:00", { exact: true }),
  ).toHaveCount(1);
  await expect(button(reopened, "Start short break")).toBeEnabled();
  await reopened.reload();
  await expect(
    reopened.getByText("Completed · 01:00", { exact: true }),
  ).toHaveCount(1);
});
