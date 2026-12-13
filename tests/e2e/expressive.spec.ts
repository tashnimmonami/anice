import { expect, test } from "./workspace-fixture";

for (const width of [320, 820, 1440]) {
  test(
    "Design Preview fits and loads local fonts at " + width + "px",
    async ({ page }) => {
      const remoteFonts: string[] = [];
      page.on("request", (request) => {
        if (
          request.resourceType() === "font" &&
          !request.url().startsWith("http://127.0.0.1:4173/")
        )
          remoteFonts.push(request.url());
      });
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/design-preview");
      await expect(page.getByText("Fictional examples")).toBeVisible();
      const dashboard = page.getByRole("tabpanel", { name: "Dashboard" });
      for (const widget of [
        "Sample note",
        "Countdown",
        "Focus timer",
        "Activity heatmap",
        "Knowledge graph",
      ]) {
        await expect(
          dashboard.getByText(widget, { exact: true }),
        ).toBeVisible();
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      expect(
        await page.evaluate(async () => {
          await document.fonts.ready;
          return [...document.fonts]
            .filter((font) => font.status === "loaded")
            .map((font) => font.family);
        }),
      ).toEqual(
        expect.arrayContaining(["DM Sans", "Space Grotesk", "JetBrains Mono"]),
      );
      expect(remoteFonts).toEqual([]);
    },
  );
}

test("keyboard search, workspace switching, tabs and dialog focus", async ({
  page,
}) => {
  await page.goto("/");
  const collapse = page.getByRole("button", { name: "Collapse sidebar" });
  await collapse.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("button", { name: "Expand sidebar" }),
  ).toBeFocused();
  const summary = page.locator("summary");
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("group", { name: "Available views" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(summary).toBeFocused();
  const availableViews = page.getByRole("group", { name: "Available views" });
  await expect(availableViews).toBeHidden();
  await summary.press("Enter");
  await summary.press("Tab");
  await page.keyboard.press("Tab");
  await expect(
    availableViews.getByRole("link", { name: "Design Preview" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/design-preview$/);
  await expect(page.getByRole("main")).toBeFocused();
  const search = page.getByRole("searchbox");
  await search.fill("overview");
  const result = page
    .getByRole("search")
    .getByRole("link", { name: "Workspace overview" });
  await expect(result).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(result).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/$/);
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Design Preview" })
    .click();
  const tab = page.getByRole("tab", { name: "Dashboard" });
  await tab.focus();
  await expect(tab).toHaveCSS("outline-width", "3px");
  await tab.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "Component states" }),
  ).toBeFocused();
  await expect(
    page.getByRole("tabpanel", { name: "Component states" }),
  ).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  const settings = page.getByRole("button", { name: "Settings", exact: true });
  await settings.focus();
  await settings.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Settings" });
  await expect(
    dialog.getByRole("button", { name: "Close dialog" }),
  ).toBeFocused();
  await page.getByRole("slider").press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(settings).toBeFocused();
  await expect(page.locator(".note-card .note-paper")).toHaveCSS(
    "font-size",
    "18px",
  );
  await page.reload();
  await expect(page.locator(".note-card .note-paper")).toHaveCSS(
    "font-size",
    "18px",
  );
  const capture = page.getByRole("button", { name: "Quick capture" });
  await capture.focus();
  await capture.press("Enter");
  const localNotes = page
    .getByRole("dialog", { name: "Quick capture" })
    .getByRole("link", { name: "Open local notes" });
  await expect(localNotes).toBeVisible();
  await localNotes.press("Enter");
  await expect(
    page.getByRole("heading", { name: "Local notes", level: 1 }),
  ).toBeVisible();
});

for (const family of ["expressive", "professional"]) {
  test(
    family + " light text and focus token pairs meet their contrast thresholds",
    async ({ page }) => {
      await page.addInitScript((value) => {
        localStorage.setItem("anice.style-family", value);
        localStorage.setItem("anice.appearance", "light");
      }, family);
      await page.goto("/design-preview");
      const results = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        function luminance(token: string) {
          const hex = style.getPropertyValue(token).trim().slice(1);
          const rgb =
            hex.length === 3
              ? [...hex].map((char) => char + char)
              : hex.match(/../g)!;
          const [r = 0, g = 0, b = 0] = rgb.map((value) => {
            const s = parseInt(value, 16) / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        }
        return [
          ["--ink", "--canvas"],
          ["--muted", "--canvas"],
          ["--muted", "--surface"],
          ["--muted", "--accent"],
          ["--ink", "--highlight"],
          ["--on-action", "--action"],
          ["--danger", "--danger-surface"],
          ["--focus", "--surface"],
          ["--focus", "--accent"],
        ].map(([first, second]) => {
          const a = luminance(first!) + 0.05,
            b = luminance(second!) + 0.05;
          return { first, second, ratio: Math.max(a, b) / Math.min(a, b) };
        });
      });
      for (const { first, second, ratio } of results)
        expect(ratio, first + " against " + second).toBeGreaterThanOrEqual(4.5);
    },
  );
}
