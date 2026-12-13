import { expect, test, type Page } from "./workspace-fixture";

const details = (page: Page) =>
  page.getByRole("region", { name: "Countdown details" });
const collections = (page: Page) =>
  page.getByText("Projects and countdowns", { exact: true });

async function widgetRows(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("anice-workspace");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    try {
      return await new Promise<{ grant: string; snapshot: unknown }[]>(
        (resolve, reject) => {
          const request = db
            .transaction("countdown-widgets")
            .objectStore("countdown-widgets")
            .getAll();
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        },
      );
    } finally {
      db.close();
    }
  });
}

test("exam countdowns track local midnight and survive edit, reload, archive and deletion", async ({
  page,
}) => {
  test.setTimeout(65000);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.clock.install({ time: new Date("2026-12-12T23:50Z") });
  await page.goto("/notes");
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Note title", exact: true })
    .fill("Private revision outline");
  await expect(
    page.getByText("Saved on device", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Tasks", exact: true }).click();
  await page.getByRole("button", { name: "New task", exact: true }).click();
  await page.getByLabel("Task title").fill("Private practice exercise");
  await page.getByRole("button", { name: "Save task", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await collections(page).click();
  await expect(page.getByText("No active countdowns.")).toBeVisible();
  await page.getByLabel("Item type").selectOption("countdown");
  await page.getByLabel("Countdown title").fill("Final examination");
  await page.getByLabel("Event type").selectOption("exam");
  await page.getByLabel("Target date").fill("2026-12-13");
  await page.getByLabel("Event time zone").fill("Europe/London");
  await page.getByLabel("Accent color").selectOption("green");
  await page.getByLabel("Subject", { exact: true }).fill("Physics");
  await page
    .getByRole("combobox", { name: "Revision plan", exact: true })
    .selectOption({ label: "Note · Private revision outline" });
  await page
    .getByLabel("Linked note or task")
    .selectOption({ label: "Task · Private practice exercise" });
  await page
    .getByRole("button", { name: "Create countdown", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Final examination", exact: true })
    .click();
  const card = details(page);
  const url = page.url();
  const status = card.locator(".event-countdown-status");
  await expect(card).toHaveAttribute("data-accent", "green");
  await expect(card).toContainText("Subject · Physics");
  await expect(
    card.getByRole("link", { name: "Private revision outline" }),
  ).toBeVisible();
  await expect(
    card.getByRole("link", { name: "Private practice exercise" }),
  ).toHaveAttribute("href", /task=/);
  await expect(status).toHaveText("1 day remaining");
  await expect.poll(() => widgetRows(page)).toEqual([]);
  await page.clock.fastForward(11 * 60 * 1000);
  await expect(status).toHaveText("Today");

  await card.getByRole("button", { name: "Authorize widget snapshot" }).click();
  const preview = card.locator('[aria-label="Public-facing widget preview"]');
  await expect(preview).toContainText("Today");
  await expect(preview).toContainText("Countdown");
  await expect
    .poll(async () => (await widgetRows(page))[0]?.snapshot)
    .toEqual({
      target: { kind: "date", date: "2026-12-13", zone: "Europe/London" },
      accent: "green",
      completed: false,
    });

  await card
    .getByRole("button", { name: "Edit countdown", exact: true })
    .click();
  const edit = page.getByRole("dialog", { name: "Edit countdown" });
  await edit.getByLabel("Event time zone").fill("Pacific/Honolulu");
  await edit.getByLabel("Hide title on public-facing widgets").uncheck();
  await edit.getByRole("button", { name: "Save countdown" }).click();
  await expect(edit).toBeHidden();
  await expect(status).toHaveText("1 day remaining");
  await expect(preview).toContainText("Final examination");
  await card.getByRole("button", { name: "Pin", exact: true }).click();
  await expect(
    card.getByRole("button", { name: "Unpin", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    card.getByRole("button", { name: "Unpin", exact: true }),
  ).toBeVisible();
  await expect(preview).toContainText("Final examination");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  const grant = (await widgetRows(page))[0]?.grant;
  await card
    .getByRole("button", { name: "Edit countdown", exact: true })
    .click();
  await edit.getByLabel("Hide title on public-facing widgets").check();
  await edit.getByRole("button", { name: "Save countdown" }).click();
  await expect(preview.getByText("Countdown", { exact: true })).toBeVisible();
  await expect
    .poll(() => widgetRows(page))
    .toEqual([
      {
        grant,
        workspace: expect.any(String),
        snapshot: {
          target: {
            kind: "date",
            date: "2026-12-13",
            zone: "Pacific/Honolulu",
          },
          accent: "green",
          completed: false,
        },
      },
    ]);
  await page.clock.fastForward(2 * 24 * 60 * 60 * 1000);
  await expect(status).toHaveText("Overdue");
  await card.getByRole("button", { name: "Mark completed" }).click();
  await expect(status).toHaveText("Completed");
  await expect(preview).toContainText("Completed");

  await card
    .getByRole("button", { name: "Archive countdown", exact: true })
    .click();
  await expect(
    card.getByRole("button", { name: "Restore countdown" }),
  ).toBeVisible();
  await expect(preview).toHaveCount(0);
  await expect.poll(() => widgetRows(page)).toEqual([]);
  await collections(page).click();
  await page.getByText("Archived countdowns", { exact: true }).click();
  await expect(
    page
      .getByRole("list", { name: "Archived countdowns" })
      .getByRole("button", { name: "Final examination" }),
  ).toBeVisible();
  await card.getByRole("button", { name: "Restore countdown" }).click();
  await card.getByRole("button", { name: "Authorize widget snapshot" }).click();
  await expect(preview).toContainText("Completed");
  await card.getByRole("button", { name: "Revoke widget access" }).click();
  await expect(preview).toHaveCount(0);
  await expect.poll(() => widgetRows(page)).toEqual([]);
  await card.getByRole("button", { name: "Authorize widget snapshot" }).click();
  await expect(preview).toBeVisible();
  await card
    .getByRole("button", { name: "Delete countdown", exact: true })
    .click();
  await card.getByRole("button", { name: "Confirm delete countdown" }).click();
  await expect(card).toHaveCount(0);
  await expect.poll(() => widgetRows(page)).toEqual([]);
  await expect(
    page.getByText("Private practice exercise", { exact: true }),
  ).toBeVisible();
  await page.goto(url);
  await expect(page.getByText("This countdown is unavailable.")).toBeVisible();
});
