import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "./workspace-fixture";

test.use({ timezoneId: "UTC" });

const nav = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Workspace", exact: true })
    .getByRole("link", { name, exact: true });
const studentTab = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Student views" })
    .getByRole("link", { name, exact: true });

async function mode(page: Page, enabled: boolean) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings
    .getByRole("checkbox", { name: "Student Mode", exact: true })
    .setChecked(enabled);
  await settings.getByRole("button", { name: "Done", exact: true }).click();
  await expect(settings).toBeHidden();
}

async function create(
  page: Page,
  type: string,
  name: string,
  fields?: { credits: string; grade: string },
) {
  await page.getByRole("button", { name: "New " + type, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New " + type, exact: true });
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);
  if (fields) {
    await dialog.getByLabel("Credits").fill(fields.credits);
    await dialog.getByLabel("Grade label").fill(fields.grade);
  }
  await save(dialog, page);
}

async function save(dialog: ReturnType<Page["getByRole"]>, page: Page) {
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

async function linkItem(page: Page, type: string, title: string) {
  const dialog = page.getByRole("dialog", { name: "Manage study links" });
  await dialog.getByLabel("Link type").selectOption(type);
  const option = dialog
    .getByLabel("Workspace record")
    .getByRole("option", { name: title, exact: type !== "focus" });
  await expect(option).toHaveCount(1);
  await dialog
    .getByLabel("Workspace record")
    .selectOption((await option.getAttribute("value"))!);
  await dialog.getByRole("button", { name: "Add link", exact: true }).click();
}

test("Student Mode is optional and restores linked curriculum, topic references and revision plans offline", async ({
  page,
  browser,
}) => {
  test.setTimeout(105_000);
  const date = new Date("2026-12-13T12:00:00Z");
  await page.clock.install({ time: date });
  await page.addInitScript(() =>
    localStorage.setItem("anice.style-family", "professional"),
  );
  await page.goto("/notes");
  await expect(page.locator("html")).toHaveAttribute(
    "data-family",
    "professional",
  );
  await expect(nav(page, "Student")).toHaveCount(0);
  await page.getByText("Manage collections", { exact: true }).click();
  await page.getByRole("button", { name: "New notebook", exact: true }).click();
  const notebook = page.getByRole("dialog", { name: "New notebook" });
  await notebook.getByLabel("Notebook name").fill("Field notebook");
  await notebook.getByRole("button", { name: "Create notebook" }).click();
  await expect(notebook).toBeHidden();
  await page.getByRole("button", { name: "New note", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Note title", exact: true })
    .fill("First lecture");
  await page
    .getByRole("textbox", { name: "Note body", exact: true })
    .fill("Survey methods");
  await expect(
    page.getByText("Saved on device", { exact: true }),
  ).toBeVisible();
  const lecture = page.url();

  await nav(page, "Tasks").click();
  await page.getByRole("button", { name: "New task", exact: true }).click();
  await page.getByLabel("Task title").fill("Field assignment");
  await page.getByLabel("Deadline date").fill("2026-12-20");
  await page.getByRole("button", { name: "Save task" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByText("Projects and countdowns", { exact: true }).click();
  await page.getByLabel("Item type").selectOption("countdown");
  await page.getByLabel("Countdown title").fill("Field examination");
  await page.getByLabel("Event type").selectOption("exam");
  await page.getByLabel("Target date").fill("2026-12-22");
  await page.getByLabel("Subject", { exact: true }).fill("Field methods");
  await page.getByRole("button", { name: "Create countdown" }).click();
  await expect(
    page.getByRole("button", { name: "Field examination", exact: true }),
  ).toBeVisible();
  await nav(page, "Timing").click();
  await page.getByText("Pomodoro settings", { exact: true }).click();
  await page.getByLabel("Focus minutes", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Save Pomodoro settings" }).click();
  await page.getByLabel("Session goal").fill("Review methodology");
  await page.getByRole("button", { name: "Start focus", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Pause", exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(70_000);
  await expect(page.locator(".timing-history")).toContainText(
    "Review methodology",
  );

  await nav(page, "Planning").click();
  await page
    .getByRole("button", { name: "Learning roadmaps", exact: true })
    .click();
  await create(page, "learning roadmap", "Field study roadmap");
  await page.getByRole("button", { name: "Add milestone" }).click();
  const milestone = page.getByRole("dialog", { name: "New milestone" });
  await milestone
    .getByRole("textbox", { name: "Name", exact: true })
    .fill("Review field notes");
  await save(milestone, page);
  await page.getByRole("button", { name: "Complete milestone" }).click();
  await expect(
    page.getByText("Measured completion · 1 of 1 complete"),
  ).toBeVisible();

  await mode(page, true);
  await nav(page, "Student").click();
  await create(page, "course", "Environmental studies");
  await create(page, "semester", "First semester");
  await create(page, "subject", "Field methods");
  await create(page, "syllabus topic", "Sampling design");
  await create(page, "syllabus topic", "Site selection");
  await page.getByRole("checkbox", { name: "Sampling design" }).click();
  await expect(page.getByText("1 of 2 topics complete")).toBeVisible();
  const topic = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("checkbox", { name: "Sampling design" }) });
  await topic.getByText("Question references", { exact: true }).click();
  await topic.getByRole("button", { name: "Add question reference" }).click();
  const question = page.getByRole("dialog", { name: "New question reference" });
  await question
    .getByLabel("Question reference")
    .fill("Explain stratified sampling.");
  await save(question, page);
  await expect(topic.getByText("Explain stratified sampling.")).toBeVisible();

  await page.getByRole("button", { name: "Manage study links" }).click();
  await linkItem(page, "notebook", "Field notebook");
  await linkItem(page, "lecture", "First lecture");
  await linkItem(page, "assignment", "Field assignment");
  await linkItem(page, "deadline-task", "Field assignment");
  await linkItem(page, "examination", "Field examination");
  await linkItem(page, "focus", "Review methodology");
  await linkItem(page, "roadmap", "Field study roadmap");
  await save(page.getByRole("dialog"), page);
  await expect(page.getByText(/Deadline 2026-12-20/).first()).toBeVisible();
  await expect(
    page.getByText(/Learning roadmap · Field study roadmap · 1 of 1 complete/),
  ).toBeVisible();
  const curriculum = page.url();
  await page
    .getByRole("link", { name: "Review methodology", exact: true })
    .click();
  await expect(
    page.locator('.timing-history [aria-current="true"]'),
  ).toContainText("Review methodology");
  await page.goto(curriculum);

  await studentTab(page, "Revision planner").click();
  await page.getByLabel("Plan name").fill("Exam review");
  await page.getByLabel("Start date").fill("2026-12-14");
  await page.getByLabel("End date").fill("2026-12-18");
  await page.getByLabel(/Excluded dates/).fill("2026-12-16");
  await page.getByRole("checkbox", { name: "Sampling design" }).check();
  await page.getByRole("checkbox", { name: "Site selection" }).check();
  await page.getByRole("button", { name: "Preview schedule" }).click();
  await expect(
    page.getByLabel("Revision date for Sampling design"),
  ).toHaveValue("2026-12-14");
  await expect(page.getByLabel("Revision date for Site selection")).toHaveValue(
    "2026-12-18",
  );
  await page
    .getByLabel("Revision date for Site selection")
    .selectOption("2026-12-17");
  await page.getByRole("button", { name: "Save revision plan" }).click();
  await expect(page.getByText("Revision plan saved.")).toBeVisible();
  const revision = page.url();

  await page.setViewportSize({ width: 320, height: 800 });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Exam review" }),
  ).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await mode(page, false);
  await expect(page.locator("html")).toHaveAttribute(
    "data-family",
    "professional",
  );
  await expect(nav(page, "Student")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Enable Student Mode" }),
  ).toBeVisible();
  await page.goto(lecture);
  await expect(
    page.getByRole("textbox", { name: "Note body", exact: true }),
  ).toHaveText("Survey methods");

  await page
    .getByRole("button", { name: "Workspace backup", exact: true })
    .click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Back up all workspaces" }).click();
  const buffer = await readFile((await (await pending).path())!);
  const clean = await browser.newContext();
  try {
    const restored = await clean.newPage();
    await restored.clock.install({ time: date });
    await restored.goto(new URL("/notes", lecture).href);
    await restored
      .getByRole("button", { name: "Skip onboarding", exact: true })
      .click();
    await expect
      .poll(() =>
        restored.evaluate(
          async () =>
            (await navigator.serviceWorker.getRegistration())?.active?.state,
        ),
      )
      .toBe("activated");
    await clean.setOffline(true);
    await restored.reload();
    await restored
      .getByRole("button", { name: "Workspace backup", exact: true })
      .click();
    await restored.getByLabel("Workspace archive").setInputFiles({
      name: "student.anice-backup.json",
      mimeType: "application/json",
      buffer,
    });
    await restored
      .getByRole("button", { name: "Restore verified archive" })
      .click();
    await expect(restored.getByRole("dialog")).toBeHidden();
    await expect(nav(restored, "Student")).toHaveCount(0);
    await restored.goto(revision);
    await restored.getByRole("button", { name: "Enable Student Mode" }).click();
    const plan = restored
      .getByRole("listitem")
      .filter({ has: restored.getByRole("heading", { name: "Exam review" }) });
    await expect(plan).toContainText("2026-12-17");
    await restored.goto(curriculum);
    await expect(restored.getByText("1 of 2 topics complete")).toBeVisible();
    await expect(
      restored.getByRole("link", { name: "First lecture", exact: true }),
    ).toBeVisible();
    await restored
      .getByText("Question references", { exact: true })
      .first()
      .click();
    await expect(
      restored.getByText("Explain stratified sampling."),
    ).toBeVisible();
  } finally {
    await clean.close();
  }
});

test("institution rules drive semester GPA, cumulative GPA and attendance validation", async ({
  page,
}) => {
  test.setTimeout(70_000);
  await page.goto("/student");
  await page.getByRole("button", { name: "Enable Student Mode" }).click();
  await create(page, "course", "Social sciences");
  await create(page, "semester", "Term one");
  await create(page, "subject", "Introductory seminar", {
    credits: "2",
    grade: "M",
  });
  await create(page, "semester", "Term two");
  await expect(
    page
      .getByRole("combobox", { name: "Semester", exact: true })
      .locator("option:checked"),
  ).toHaveText("Term two");
  await create(page, "subject", "Methods", { credits: "4", grade: "D" });
  await studentTab(page, "Calculators").click();
  await page.getByRole("button", { name: "Set institution rules" }).click();
  const dialog = page.getByRole("dialog", { name: "Institution rules" });
  await dialog.getByLabel("Institution or policy name").fill("Example college");
  await dialog.getByLabel("Maximum grade points").fill("10");
  await dialog.getByLabel("Minimum attendance (%)").fill("75");
  await dialog.getByRole("button", { name: "Add grade" }).click();
  await dialog.getByLabel("Grade label").nth(0).fill("M");
  await dialog.getByLabel("Grade points", { exact: true }).nth(0).fill("7");
  await dialog.getByRole("button", { name: "Add grade" }).click();
  await dialog.getByLabel("Grade label").nth(1).fill("D");
  await dialog.getByLabel("Grade points", { exact: true }).nth(1).fill("11");
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "points within your scale",
  );
  await dialog.getByLabel("Grade points", { exact: true }).nth(1).fill("10");
  await save(dialog, page);
  await expect(page.getByText("10.00 / 10", { exact: true })).toBeVisible();
  await expect(page.getByText("9.00 / 10", { exact: true })).toBeVisible();
  await page.getByLabel("Present sessions").fill("2");
  await page.getByLabel("Absent sessions").fill("1");
  await page.getByLabel("Excused sessions").fill("1");
  await page.getByRole("button", { name: "Calculate attendance" }).click();
  await expect(page.getByText("66.67%", { exact: true })).toBeVisible();
  await expect(page.getByText(/1 additional attended session/)).toBeVisible();
  await page.getByRole("button", { name: "Edit institution rules" }).click();
  await dialog.getByLabel("Excused attendance").selectOption("present");
  await dialog.getByLabel("Grade weighting").selectOption("equal");
  await save(dialog, page);
  await expect(page.getByText("8.50 / 10", { exact: true })).toBeVisible();
  await expect(page.getByText("75.00%", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("8.50 / 10", { exact: true })).toBeVisible();
});
