import { expect, test, type Page } from "./workspace-fixture";

function settings(page: Page) {
  return page.getByRole("dialog", { name: "Settings" });
}

async function openSettings(page: Page) {
  await page.getByRole("button", { name: "Settings" }).click();
  return settings(page);
}

test("saved dark and AMOLED preferences apply before application assets", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("anice.appearance", "dark");
    localStorage.setItem("anice.black-canvas", "true");
  });
  await page.route("**/assets/**", (route) => route.abort());
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-appearance", "dark");
  await expect(root).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(root).toHaveCSS("color-scheme", "dark");
});

test("explicit preferences persist and Match Device responds to system changes", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-appearance", "dark");
  const dialog = await openSettings(page);
  await expect(
    dialog.getByRole("checkbox", { name: "Match Device" }),
  ).toBeChecked();
  await dialog.getByLabel("Workspace style").selectOption("expressive-light");
  await dialog
    .getByRole("checkbox", { name: "True-black canvas in Expressive Dark" })
    .check();
  await expect(root).toHaveCSS("background-color", "rgb(250, 248, 242)");
  await page.reload();
  await expect(root).toHaveAttribute("data-appearance", "light");
  await openSettings(page);
  await expect(
    dialog.getByRole("checkbox", {
      name: "True-black canvas in Expressive Dark",
    }),
  ).toBeChecked();
  await dialog.getByLabel("Workspace style").selectOption("expressive-dark");
  await expect(root).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(dialog).toHaveCSS("background-color", "rgb(38, 34, 49)");
  await page.reload();
  await expect(root).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await openSettings(page);
  await dialog.getByRole("checkbox", { name: "Match Device" }).check();
  await page.emulateMedia({ colorScheme: "light" });
  await expect(root).toHaveAttribute("data-appearance", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveAttribute("data-appearance", "dark");
  await dialog
    .getByRole("checkbox", { name: "True-black canvas in Expressive Dark" })
    .uncheck();
  await expect(root).toHaveCSS("background-color", "rgb(18, 17, 22)");
});

test("switching appearance preserves route, scroll, preview state and unsaved input", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 680 });
  await page.goto("/design-preview");
  await page.getByRole("searchbox").fill("project");
  const sample = page.locator(".note-paper p");
  const selection = await sample.evaluate((node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(range);
    return getSelection()?.toString();
  });
  expect(selection).toContain("Look for spaces");
  await page.evaluate(() => window.scrollTo(0, 400));
  const before = await page.evaluate(() => window.scrollY);
  expect(before).toBeGreaterThan(0);
  // Use the visible sticky toolbar without scrolling its normal layout box into view.
  const button = await page
    .getByRole("button", { name: "Settings" })
    .boundingBox();
  expect(button).not.toBeNull();
  await page.mouse.click(
    button!.x + button!.width / 2,
    button!.y + button!.height / 2,
  );
  const dialog = settings(page);
  await dialog.getByLabel("Workspace style").selectOption("expressive-dark");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page).toHaveURL(/design-preview$/);
  await expect(page.getByRole("searchbox")).toHaveValue("project");
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString()))
    .toBe(selection);

  await page.getByRole("tab", { name: "Component states" }).click();
  await openSettings(page);
  await dialog.getByLabel("Workspace style").selectOption("expressive-light");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(
    page.getByRole("tab", { name: "Component states" }),
  ).toHaveAttribute("aria-selected", "true");
});

test("dark palette keeps text, focus and controls legible and honors reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/design-preview");
  const pairs = await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    const luminance = (name: string) => {
      const hex = style
        .getPropertyValue("--" + name)
        .trim()
        .slice(1);
      const values =
        hex.match(/.{2}/g)?.map((value) => {
          const channel = parseInt(value, 16) / 255;
          return channel <= 0.04045
            ? channel / 12.92
            : ((channel + 0.055) / 1.055) ** 2.4;
        }) ?? [];
      return values.reduce(
        (sum, value, index) =>
          sum + value * ([0.2126, 0.7152, 0.0722][index] ?? 0),
        0,
      );
    };
    return [
      ["ink", "canvas"],
      ["muted", "canvas"],
      ["muted", "surface"],
      ["muted", "accent"],
      ["muted", "raised"],
      ["on-action", "action"],
      ["on-action", "action-hover"],
      ["on-highlight", "highlight"],
      ["danger", "danger-surface"],
      ["focus", "raised"],
      ["focus", "accent"],
      ["field-border", "surface"],
    ].map(([foreground, background]) => {
      const first = luminance(foreground!) + 0.05;
      const second = luminance(background!) + 0.05;
      return {
        foreground,
        background,
        ratio: Math.max(first, second) / Math.min(first, second),
      };
    });
  });
  for (const pair of pairs)
    expect(
      pair.ratio,
      pair.foreground + " / " + pair.background,
    ).toBeGreaterThanOrEqual(pair.foreground === "field-border" ? 3 : 4.5);
  await page.getByRole("tab", { name: "Component states" }).click();
  await expect(page.locator(".spinner")).toHaveCSS("animation-name", "none");
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByText("Focus or hover for help").hover();
  await expect(page.getByRole("tooltip")).toBeVisible();
});
