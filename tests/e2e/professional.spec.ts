import { expect, test } from "./workspace-fixture";

test("Professional Light starts before application assets on a dark device", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => {
    localStorage.setItem("anice.style-family", "professional");
    localStorage.setItem("anice.appearance", "light");
    localStorage.setItem("anice.black-canvas", "true");
    localStorage.setItem("anice.density", "compact");
  });
  await page.route("**/assets/**", (route) => route.abort());
  await page.goto("/");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-family", "professional");
  await expect(root).toHaveAttribute("data-density", "compact");
  await expect(root).toHaveAttribute("data-appearance", "light");
  await expect(root).toHaveCSS("background-color", "rgb(245, 247, 250)");
});

test("family and density persist independently and preserve the current view", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/design-preview");
  await page.getByRole("tab", { name: "Component states" }).click();
  const sidebar = page.getByRole("button", { name: "Collapse sidebar" });
  await sidebar.click();
  await page.getByRole("searchbox").fill("project");
  const settings = page.getByRole("button", { name: "Settings" });
  await settings.click();
  const dialog = page.getByRole("dialog", { name: "Settings" });
  await dialog
    .getByRole("checkbox", { name: "True-black canvas in Expressive Dark" })
    .check();
  await dialog.getByRole("radio", { name: "Compact" }).check();
  await dialog.getByLabel("Workspace style").selectOption("professional-light");
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-family", "professional");
  await expect(root).toHaveAttribute("data-density", "compact");
  await expect(root).toHaveAttribute("data-appearance", "light");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page).toHaveURL(/design-preview$/);
  await expect(
    page.getByRole("tab", { name: "Component states" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("button", { name: "Expand sidebar" }),
  ).toBeVisible();
  await expect(page.getByRole("searchbox")).toHaveValue("project");
  await expect(page.locator(".state-grid .card").first()).toHaveCSS(
    "padding",
    "16px",
  );
  await expect(page.locator(".state-grid .card").first()).toHaveCSS(
    "border-radius",
    "12px",
  );

  await page.reload();
  await settings.click();
  await expect(dialog.getByLabel("Workspace style")).toHaveValue(
    "professional-light",
  );
  await expect(dialog.getByRole("radio", { name: "Compact" })).toBeChecked();
  await dialog.getByRole("radio", { name: "Comfortable" }).check();
  await expect(page.locator(".note-card")).toHaveCSS("padding", "24px");
  await dialog.getByLabel("Workspace style").selectOption("expressive-dark");
  await expect(
    dialog.getByRole("checkbox", { name: "Match Device" }),
  ).not.toBeChecked();
  await expect(root).toHaveAttribute("data-black-canvas", "");
  await expect(root).toHaveAttribute("data-density", "comfortable");
  await dialog.getByRole("radio", { name: "Compact" }).check();
  await expect(page.locator(".note-card")).toHaveCSS("padding", "16px");
});

for (const width of [320, 820, 1440]) {
  test(
    "Professional Light shares all destinations and dashboard content at " +
      width +
      "px",
    async ({ page }) => {
      await page.addInitScript(() =>
        localStorage.setItem("anice.style-family", "professional"),
      );
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/");
      await expect(page.locator(".welcome-art")).toBeHidden();
      const routes = [
        "Design Preview",
        "Capabilities",
        "Project guide",
        "Overview",
      ];
      for (const name of routes) {
        await page
          .getByRole("navigation")
          .getByRole("link", { name, exact: true })
          .click();
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
      }
      await page
        .getByRole("navigation")
        .getByRole("link", { name: "Design Preview" })
        .click();
      await expect(
        page.getByRole("heading", { name: "Field notes on quiet places" }),
      ).toBeVisible();
      const dashboard = page.getByRole("tabpanel", { name: "Dashboard" });
      await expect(dashboard.getByText("Sample focus session")).toBeVisible();
      await expect(
        dashboard.getByText("12 weeks of sample activity"),
      ).toBeVisible();
      await expect(
        dashboard.getByText("Fieldwork connects to Light, Places and Color."),
      ).toBeVisible();
      const fonts = await page.evaluate(async () => {
        await document.fonts.ready;
        return [...document.fonts]
          .filter((font) => font.status === "loaded")
          .map((font) => font.family);
      });
      expect(fonts).toEqual(
        expect.arrayContaining(["Inter Variable", "JetBrains Mono"]),
      );
      await expect(page.locator(".note-card .note-paper")).toHaveCSS(
        "font-size",
        "17px",
      );
    },
  );
}
