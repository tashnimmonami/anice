import { expect, test, type Page } from "./workspace-fixture";
test.use({ timezoneId: "UTC" });
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
async function deck(p: Page, name: string) {
  await button(p, "New deck").click();
  await p.getByLabel("Deck name").fill(name);
  await button(p, "Save deck").click();
  await expect(p.getByRole("dialog")).toBeHidden();
}
async function question(p: Page) {
  await button(p, "New card").click();
  await p
    .getByRole("textbox", { name: "Question", exact: true })
    .fill("What is the capital?");
  await p.getByLabel("Correct answer").fill("Oslo");
  await button(p, "Save card").click();
  await expect(p.getByRole("dialog")).toBeHidden();
}
test("ratings, undo, missed-question practice and deck management work offline", async ({
  page,
  context,
}) => {
  test.setTimeout(90000);
  await page.goto("/");
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Flashcards", exact: true })
    .click();
  await deck(page, "Geography");
  await question(page);
  await button(page, "Edit card").click();
  await page
    .getByRole("textbox", { name: "Question", exact: true })
    .fill("Capital of Norway?");
  await button(page, "Save card").click();
  await expect(
    page.getByRole("heading", { name: "Capital of Norway?" }),
  ).toBeVisible();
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
  await button(page, "Start review").click();
  await button(page, "Reveal answer").click();
  await button(page, "Good").dblclick();
  await expect(page.getByText("Daily queue complete")).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Undo last rating" })
    .click();
  await button(page, "Reveal answer").click();
  await button(page, "Easy").click();
  await expect(page.getByText("Daily queue complete")).toBeVisible();
  await button(page, "Close").click();
  await button(page, "Practice quiz").click();
  await page.getByLabel("Your answer").fill("Bergen");
  await button(page, "Check answer").click();
  await expect(page.getByText("Incorrect", { exact: true })).toBeVisible();
  await button(page, "Finish session").click();
  await button(page, "Practice missed questions").click();
  await page.getByLabel("Your answer").fill("Oslo");
  await button(page, "Check answer").click();
  await button(page, "Finish session").click();
  await expect(page.getByText(/100% accuracy/)).toBeVisible();
  await button(page, "Close").click();
  await page.goto("/activity");
  await page.getByLabel("Activity filter").selectOption("flashcards");
  await expect(
    page
      .getByRole("region", { name: "Annual activity" })
      .locator('[data-day="' + new Date().toISOString().slice(0, 10) + '"]'),
  ).toHaveAccessibleName(/1 review|1 card|1 flashcard/i);
  await page.goto("/learning");
  await button(page, "Geography").click();
  await button(page, "Duplicate deck").click();
  await expect(button(page, "Geography (copy)")).toBeVisible();
  const downloaded = page.waitForEvent("download");
  await button(page, "Export deck").click();
  const path = await (await downloaded).path();
  await page.getByLabel("Import deck JSON").setInputFiles(path!);
  await expect(button(page, "Geography")).toHaveCount(2);
  await button(page, "Delete card").click();
  await button(page, "Confirm delete").click();
  await expect(page.getByText("This selection has no cards.")).toBeVisible();
  await button(page, "Delete deck").click();
  await button(page, "Confirm delete").click();
  await expect(button(page, "Geography")).toHaveCount(1);
});
test("topic graph shows measured recall and separate persistent self-assessment", async ({
  page,
}) => {
  await page.goto("/student");
  await button(page, "Enable Student Mode").click();
  for (const [kind, name] of [
    ["course", "Math"],
    ["semester", "Spring"],
    ["subject", "Geometry"],
    ["syllabus topic", "Triangles"],
  ]) {
    await button(page, "New " + kind).click();
    await page
      .getByRole("dialog")
      .getByLabel("Name", { exact: true })
      .fill(name!);
    await button(page, "Save").click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  await page.getByRole("link", { name: "Subject flashcards" }).click();
  await button(page, "New deck").click();
  await page.getByLabel("Deck name").fill("Shapes");
  await page
    .getByRole("combobox", { name: "Syllabus topic", exact: true })
    .selectOption({ label: "Triangles" });
  await button(page, "Save deck").click();
  await question(page);
  await page.goto("/graph");
  await page.getByLabel("Show learning progress").check();
  await button(page, "Triangles · Not studied").click();
  await button(page, "Log topic revision").click();
  await expect(button(page, "Triangles · Currently learning")).toBeVisible();
  await expect(
    page.getByText("Measured performance · No recall attempts"),
  ).toBeVisible();
  await page
    .getByLabel("Self-assessed understanding")
    .selectOption("Strong recall");
  await expect(page.getByLabel("Self-assessed understanding")).toHaveValue(
    "Strong recall",
  );
  await page.getByRole("link", { name: "Practice this topic" }).click();
  await page.getByLabel("Your answer").fill("Incorrect");
  await button(page, "Check answer").click();
  await button(page, "Finish session").click();
  await expect(page.getByText("Session complete")).toBeVisible();
  await page.goto("/graph");
  await page.getByLabel("Show learning progress").check();
  await button(page, "Triangles · Needs revision").click();
  await expect(page.getByLabel("Self-assessed understanding")).toHaveValue(
    "Strong recall",
  );
  await expect(page.getByText(/Quiz 0\/1/)).toBeVisible();
});

test("a selected note passage stays linked and simultaneous ratings commit once", async ({
  page,
  context,
}) => {
  test.setTimeout(75000);
  await page.goto("/notes");
  await button(page, "New note").click();
  await page.getByLabel("Note title", { exact: true }).fill("Polar regions");
  const body = page.getByRole("textbox", { name: "Note body", exact: true });
  await body.fill("Arctic Ocean");
  await expect(
    page.getByText("Saved on device", { exact: true }),
  ).toBeVisible();
  await body.focus();
  await page.keyboard.press("Control+a");
  await button(page, "Make flashcard from selection").click();
  await deck(page, "Oceans");
  await button(page, "Create from selection").click();
  await expect(page.getByLabel("Correct answer")).toHaveValue("Arctic Ocean");
  await page
    .getByRole("textbox", { name: "Question", exact: true })
    .fill("Which ocean surrounds the North Pole?");
  await button(page, "Save card").click();
  await expect(page.getByRole("link", { name: "Source note" })).toBeVisible();
  const other = await context.newPage();
  await other.goto(page.url());
  for (const p of [page, other]) {
    await button(p, "Start review").click();
    await button(p, "Reveal answer").click();
  }
  await Promise.all(
    [page, other].map((p) =>
      button(p, "Good").evaluate((el) => (el as HTMLButtonElement).click()),
    ),
  );
  await expect(page.getByText("Daily queue complete")).toBeVisible();
  await other.close();
  await button(page, "Close").click();
  await page.goto("/activity");
  await page.getByLabel("Activity filter").selectOption("flashcards");
  await expect(
    page
      .getByRole("region", { name: "Annual activity" })
      .locator('[data-day="' + new Date().toISOString().slice(0, 10) + '"]'),
  ).toHaveAccessibleName(/1 review$/);
});

test("exam decks, calendar reviews and dashboard statistics use the same ratings", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.clock.setFixedTime(new Date("2026-12-13T12:00:00Z"));
  await page.goto("/tasks");
  await page.getByText("Projects and countdowns", { exact: true }).click();
  await page.getByLabel("Item type").selectOption("countdown");
  await page.getByLabel("Countdown title").fill("Winter exam");
  await page.getByLabel("Event type").selectOption("exam");
  await page.getByLabel("Target date").fill("2026-12-22");
  await page.getByLabel("Subject", { exact: true }).fill("Geography");
  await button(page, "Create countdown").click();
  await button(page, "Winter exam").click();
  await page.getByRole("link", { name: "Exam revision decks" }).click();
  await deck(page, "Winter revision");
  await button(page, "New card").click();
  await page
    .getByRole("combobox", { name: "Card type" })
    .selectOption("Multiple choice");
  await page
    .getByRole("textbox", { name: "Question", exact: true })
    .fill("Capital of Sweden?");
  await page.getByLabel("Correct answer").fill("Stockholm");
  await page.getByLabel("Incorrect choices").fill("Oslo\nHelsinki");
  await button(page, "Save card").click();
  await button(page, "Practice quiz").click();
  await button(page, "Stockholm").click();
  await expect(page.getByText("Correct", { exact: true })).toBeVisible();
  await button(page, "Finish session").click();
  await expect(page.getByText("Session complete")).toBeVisible();
  await button(page, "Close").click();
  await button(page, "Start review").click();
  await button(page, "Reveal answer").click();
  await button(page, "Good").click();
  await expect(page.getByText("Daily queue complete")).toBeVisible();
  await page.goto("/tasks?view=calendar");
  await expect(
    page
      .getByRole("region", { name: "Task calendar" })
      .getByRole("link", { name: /1 scheduled flashcard review/ }),
  ).toBeVisible();
  await page.goto("/");
  await button(page, "Customize dashboard").click();
  for (const [name, content] of [
    ["Daily reviews", "1 rating today"],
    ["Cards due", "0 scheduled cards due"],
    ["Learning progress", "1 deck"],
    ["Revision statistics", "100% quiz accuracy"],
  ]) {
    await button(page, "Add widget").click();
    await button(page, "Add " + name).click();
    await expect(page.getByRole("region", { name, exact: true })).toContainText(
      content!,
    );
  }
  await page.setViewportSize({ width: 320, height: 680 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/learning");
  await expect(
    page.getByRole("heading", { name: "Capital of Sweden?" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});
